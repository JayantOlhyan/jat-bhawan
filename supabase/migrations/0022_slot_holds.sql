-- Slot holds: a customer picks a free hall slot (or rooms) and it is kept for
-- them until a deadline, as a cinema keeps a seat while you pay.
--
--   enquiry ─► tentative (held until hold_expires_at) ─► confirmed
--                 └─ deadline passes: the slot is free again
--
-- What counts as held (booking_is_held): a tentative booking whose deadline has
-- not passed, or whose payment the office is still checking, or whose advance
-- has been received. It is worked out from the clock each time, so an expired
-- hold frees its slot at once and no background job is needed.
--
-- Two people pressing at the same moment: both the public hold and the office's
-- changes go through bookings_no_clash(), which takes one lock per date (one for
-- all rooms) before it looks. The second one is refused.
--
-- When the office marks a payment as received and the whole advance is in, the
-- booking is confirmed in the same step.
--
-- Safe to run twice. Needs 0021. Apply before deploying the code that uses it.
--
-- Rollback (revert the code first):
--   re-run booking_problem(), bookings_no_clash() + its trigger, ask_booking_advance(),
--   verify_booking_payment() and reject_booking_payment() from 0021, then:
--   drop function if exists public.hold_booking(jsonb), public.release_booking_hold(text), public.extend_booking_hold(uuid),
--     public.public_hall_slots(date, date), public.room_stays(date, date), public.booking_is_held(public.bookings), public.booking_lock(public.bookings);
--   alter table public.bookings drop column if exists hold_expires_at;
--   alter table public.booking_settings drop column if exists request_hold_hours, drop column if exists pay_hold_hours;

alter table public.bookings add column if not exists hold_expires_at timestamptz;
alter table public.booking_settings
  -- How long an online request keeps its slot while the office calls. 0: online requests hold nothing.
  add column if not exists request_hold_hours int not null default 24 constraint booking_settings_request_hold check (request_hold_hours between 0 and 168),
  -- How long the customer has to pay once the office asks for the advance.
  add column if not exists pay_hold_hours int not null default 48 constraint booking_settings_pay_hold check (pay_hold_hours between 1 and 720);

create index if not exists bookings_live_date_idx on public.bookings (date) where status in ('confirmed', 'tentative');

create or replace function public.booking_is_held(b public.bookings) returns boolean
language sql stable set search_path = public as $$
  select b.status = 'tentative' and (
    coalesce(b.hold_expires_at > clock_timestamp(), false)
    or coalesce(b.advance_paise, 0) > 0
    or exists (select 1 from public.booking_payments p where p.booking_id = b.id and p.status = 'pending')
  )
$$;

-- Room stays overlap across dates, so they share one lock; halls lock their date.
create or replace function public.booking_lock(b public.bookings) returns void
language sql set search_path = public as $$
  select pg_advisory_xact_lock(hashtext(case when b.event_type = 'rooms' then 'booking:rooms' else 'booking:' || b.date::text end))
$$;

-- As 0021, and now a live hold blocks too. A confirmed booking is reported
-- before a hold, because a hold may still come free.
create or replace function public.booking_problem(b public.bookings) returns text
language plpgsql stable set search_path = public as $$
declare v_total int; v_confirmed int; v_held int; n int; v_answer text;
begin
  if b.event_type = 'rooms' then
    if b.rooms is null or b.nights is null then return 'ROOMS_REQUIRED'; end if;
    select rooms_total into v_total from public.booking_settings where id = 1;
    v_total := coalesce(v_total, 24);
    for n in 0 .. b.nights - 1 loop
      select coalesce(sum(o.rooms) filter (where o.status = 'confirmed'), 0),
             coalesce(sum(o.rooms) filter (where o.status = 'tentative' and public.booking_is_held(o)), 0)
        into v_confirmed, v_held
        from public.bookings o
       where o.id <> b.id and o.status in ('confirmed', 'tentative') and o.event_type = 'rooms'
         and b.date + n >= o.date and b.date + n < o.date + o.nights;
      if b.rooms + v_confirmed > v_total then return 'ROOMS_FULL'; end if;
      if b.rooms + v_confirmed + v_held > v_total then v_answer := 'ROOMS_HELD'; end if;
    end loop;
    return v_answer;
  end if;

  if b.hall is null then return 'HALL_REQUIRED'; end if;
  select case when bool_or(o.status = 'confirmed') then 'BOOKING_CONFLICT' when count(*) > 0 then 'SLOT_HELD' end into v_answer
    from public.bookings o
   where o.id <> b.id and o.date = b.date and o.event_type <> 'rooms'
     and (o.slot = 'full' or b.slot = 'full' or o.slot = b.slot)
     -- A confirmed hall booking left without a hall (from before 0018) holds this hall too.
     and ((o.status = 'confirmed' and (o.hall = b.hall or o.hall is null))
       or (o.status = 'tentative' and o.hall = b.hall and public.booking_is_held(o)));
  return v_answer;
end $$;

create or replace function public.bookings_no_clash() returns trigger
language plpgsql set search_path = public as $$
declare v_problem text;
begin
  if new.status not in ('confirmed', 'tentative') then return new; end if;
  if new.status = 'tentative' then
    -- A hall booking with no hall chosen, or rooms with no numbers, cannot hold anything yet.
    if (new.event_type = 'rooms' and (new.rooms is null or new.nights is null)) or (new.event_type <> 'rooms' and new.hall is null) then
      return new;
    end if;
    -- Saving a note must not fail or restart the clock: only a change of what is held matters.
    if tg_op = 'UPDATE' and old.status = 'tentative' and (old.date, old.slot, old.event_type) = (new.date, new.slot, new.event_type)
       and old.hall is not distinct from new.hall and old.rooms is not distinct from new.rooms and old.nights is not distinct from new.nights then
      return new;
    end if;
  end if;
  perform public.booking_lock(new);
  v_problem := public.booking_problem(new);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = 'P0001',
      hint = case v_problem
        when 'HALL_REQUIRED' then 'Choose the hall (ground floor or basement) before confirming.'
        when 'ROOMS_REQUIRED' then 'Enter the number of rooms and nights before confirming.'
        when 'ROOMS_FULL' then 'Not enough rooms are free on every night of the stay.'
        when 'ROOMS_HELD' then 'Some of these rooms are on hold for another booking.'
        when 'SLOT_HELD' then 'That hall is on hold for another booking on this date and slot.'
        else 'That hall is already confirmed for another booking on this date and slot.' end;
  end if;
  if new.status = 'tentative' and coalesce(new.hold_expires_at <= clock_timestamp(), true) then
    new.hold_expires_at := clock_timestamp() + make_interval(hours => coalesce((select pay_hold_hours from public.booking_settings where id = 1), 48));
  end if;
  return new;
end $$;

drop trigger if exists bookings_no_clash on public.bookings;
create trigger bookings_no_clash before insert or update of status, date, slot, hall, event_type, rooms, nights on public.bookings
  for each row execute function public.bookings_no_clash();

-- ── The customer holds a slot ─────────────────────────────────────────────
-- p: date, slot, hall, name, mobile, event_type, guests, message, rooms, nights
-- (checked by the server first). At most 3 unpaid live holds for one mobile:
-- both halls and rooms for one wedding, and no more.
create or replace function public.hold_booking(p jsonb) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_hours int;
begin
  select request_hold_hours into v_hours from public.booking_settings where id = 1;
  if coalesce(v_hours, 0) = 0 then raise exception 'HOLDS_OFF'; end if;
  if p->>'event_type' = 'rooms' then
    if p->>'rooms' is null or p->>'nights' is null then raise exception 'ROOMS_REQUIRED'; end if;
  elsif p->>'hall' is null then raise exception 'HALL_REQUIRED';
  end if;
  perform pg_advisory_xact_lock(hashtext('hold:' || (p->>'mobile')));
  if (select count(*) from public.bookings o
      where o.mobile = p->>'mobile' and coalesce(o.advance_paise, 0) = 0 and public.booking_is_held(o)) >= 3 then
    raise exception 'HOLD_LIMIT';
  end if;
  insert into public.bookings (date, slot, hall, status, name, mobile, event_type, guests, message, rooms, nights, pay_token, hold_expires_at)
  values ((p->>'date')::date, p->>'slot', p->>'hall', 'tentative', p->>'name', p->>'mobile', p->>'event_type', (p->>'guests')::int,
          coalesce(p->>'message', ''), (p->>'rooms')::int, (p->>'nights')::int,
          encode(extensions.gen_random_bytes(16), 'hex'), clock_timestamp() + make_interval(hours => v_hours))
  returning * into b;
  return b;
end $$;

-- The customer gives the slot back. Not once money is involved: then the office decides.
create or replace function public.release_booking_hold(p_token text) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where pay_token = p_token for update;
  if not found or b.status <> 'tentative' then raise exception 'BOOKING_CLOSED'; end if;
  if coalesce(b.advance_paise, 0) > 0 or exists (select 1 from public.booking_payments where booking_id = b.id and status = 'pending') then
    raise exception 'PAYMENT_PENDING';
  end if;
  update public.bookings set status = 'cancelled' where id = b.id returning * into b;
  return b;
end $$;

-- The office gives more time (or holds an expired booking again, if the slot is still free).
create or replace function public.extend_booking_hold(p_id uuid) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_problem text;
begin
  select * into b from public.bookings where id = p_id for update;
  if not found or b.status <> 'tentative' then raise exception 'BOOKING_CLOSED'; end if;
  perform public.booking_lock(b);
  v_problem := public.booking_problem(b);
  if v_problem is not null then raise exception '%', v_problem; end if;
  update public.bookings set hold_expires_at = greatest(hold_expires_at, clock_timestamp())
      + make_interval(hours => (select pay_hold_hours from public.booking_settings where id = 1))
   where id = p_id returning * into b;
  return b;
end $$;

-- As 0021, and asking for the advance (re)starts the time to pay.
create or replace function public.ask_booking_advance(p_id uuid, p_amount bigint, p_due bigint) returns public.bookings
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_problem text;
begin
  select * into b from public.bookings where id = p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('enquiry', 'tentative', 'confirmed') then raise exception 'BOOKING_CLOSED'; end if;
  if p_amount is null or p_due is null or p_due <= 0 or p_due > p_amount then raise exception 'ADVANCE_AMOUNT'; end if;
  if p_due <= coalesce(b.advance_paise, 0) then raise exception 'ADVANCE_ALREADY_PAID'; end if;
  -- Changing the sum while a payment waits would make the two disagree.
  if exists (select 1 from public.booking_payments where booking_id = p_id and status = 'pending') then raise exception 'PAYMENT_PENDING'; end if;
  perform public.booking_lock(b);
  v_problem := public.booking_problem(b);
  if v_problem is not null then raise exception '%', v_problem; end if;
  update public.bookings set
    amount_paise = p_amount, advance_due_paise = p_due,
    pay_token = coalesce(pay_token, encode(extensions.gen_random_bytes(16), 'hex')),
    status = case when status = 'enquiry' then 'tentative' else status end,
    hold_expires_at = case when status = 'confirmed' then hold_expires_at
      else greatest(hold_expires_at, clock_timestamp() + make_interval(hours => (select pay_hold_hours from public.booking_settings where id = 1))) end
  where id = p_id returning * into b;
  return b;
end $$;

-- As 0021, and once the whole advance is in, the booking is confirmed too. If
-- the slot went to someone else meanwhile, the money is still recorded and the
-- booking stays tentative for the office to sort out.
create or replace function public.verify_booking_payment(p_id uuid, p_actor text) returns public.booking_payments
language plpgsql security definer set search_path = public as $$
declare p public.booking_payments; b public.bookings; v_booking uuid;
begin
  -- Booking first, then payment: the same lock order as the functions above.
  select booking_id into v_booking from public.booking_payments where id = p_id;
  if not found then raise exception 'Payment not found'; end if;
  perform 1 from public.bookings where id = v_booking for update;
  select * into p from public.booking_payments where id = p_id for update;
  if p.status = 'verified' then return p; end if;
  if p.status <> 'pending' then raise exception 'PAYMENT_DECIDED'; end if;
  update public.booking_payments set status = 'verified', decided_by = p_actor, decided_at = now() where id = p_id returning * into p;
  update public.bookings set advance_paise = coalesce(advance_paise, 0) + p.amount_paise where id = p.booking_id returning * into b;
  if b.status = 'tentative' and b.advance_paise >= coalesce(b.advance_due_paise, 0) then
    perform public.booking_lock(b);
    if public.booking_problem(b) is null then
      update public.bookings set status = 'confirmed' where id = b.id;
    end if;
  end if;
  return p;
end $$;

-- As 0021, and the customer gets at least a day to send the right UTR.
create or replace function public.reject_booking_payment(p_id uuid, p_actor text, p_reason text) returns public.booking_payments
language plpgsql security definer set search_path = public as $$
declare p public.booking_payments; v_booking uuid;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  select booking_id into v_booking from public.booking_payments where id = p_id;
  perform 1 from public.bookings where id = v_booking for update;
  update public.booking_payments set status = 'rejected', reject_reason = trim(p_reason), decided_by = p_actor, decided_at = now()
  where id = p_id and status = 'pending' returning * into p;
  if not found then raise exception 'PAYMENT_DECIDED'; end if;
  update public.bookings set hold_expires_at = greatest(hold_expires_at, clock_timestamp() + interval '24 hours')
   where id = p.booking_id and status = 'tentative';
  return p;
end $$;

-- ── What the public calendars show: no names, no numbers ──────────────────
-- hold_until is null for a confirmed slot, and for a hold with a payment being checked.
create or replace function public.public_hall_slots(p_from date, p_to date)
returns table (date date, slot text, hall text, status text, hold_until timestamptz)
language sql stable set search_path = public as $$
  select b.date, b.slot, b.hall, b.status,
         case when b.status = 'tentative' and coalesce(b.advance_paise, 0) = 0
               and not exists (select 1 from public.booking_payments p where p.booking_id = b.id and p.status = 'pending')
              then b.hold_expires_at end
    from public.bookings b
   where b.event_type <> 'rooms' and b.date between p_from and p_to
     and (b.status = 'confirmed' or (b.status = 'tentative' and b.hall is not null and public.booking_is_held(b)))
$$;

create or replace function public.room_stays(p_from date, p_to date)
returns table (date date, rooms int, nights int, status text)
language sql stable set search_path = public as $$
  select b.date, b.rooms, b.nights, b.status
    from public.bookings b
   where b.event_type = 'rooms' and b.rooms is not null and b.nights is not null
     and b.date <= p_to and b.date + b.nights > p_from
     and (b.status = 'confirmed' or (b.status = 'tentative' and public.booking_is_held(b)))
$$;

-- ── Security: server only ─────────────────────────────────────────────────
revoke execute on function public.hold_booking(jsonb), public.release_booking_hold(text), public.extend_booking_hold(uuid),
  public.public_hall_slots(date, date), public.room_stays(date, date), public.booking_is_held(public.bookings),
  public.booking_lock(public.bookings) from public, anon, authenticated;
grant execute on function public.hold_booking(jsonb), public.release_booking_hold(text), public.extend_booking_hold(uuid),
  public.public_hall_slots(date, date), public.room_stays(date, date), public.booking_is_held(public.bookings),
  public.booking_lock(public.bookings) to service_role;
