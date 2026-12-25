-- Guest rooms counted per night, and advance payments for hall and room bookings.
--
-- Rooms: a guest-room booking (event_type 'rooms') now records how many rooms
-- and nights. Confirming one is refused when any night of the stay would go over
-- the number of rooms (booking_settings.rooms_total, 24), as a hall is refused
-- when it is taken. Enquiries and tentative bookings hold nothing, as for halls.
--
-- Advance: the office agrees the rent by phone, then asks for an advance. That
-- gives the booking a private link (pay_token) where the customer sees the
-- booking, pays by UPI and enters the UTR. Each UTR is a booking_payments row
-- that the office checks against the bank statement; a verified one is added
-- to bookings.advance_paise. Nothing is paid or confirmed automatically.
--
-- UTRs: one UTR = one live payment, across donations, membership fees and
-- booking advances. This replaces donations_utr_guard() (0008) and
-- applications_utr_guard() (0009): both keep their rule and now check all
-- three tables.
--
-- Safe to run twice. Apply before deploying the code that uses it.
--
-- Rollback (revert the code first; this drops the record of advance payments):
--   re-run the bookings_no_clash() function and trigger from 0018, and the two
--   *_utr_guard() functions from 0008 and 0009 (or the later migration that last set them), then:
--   drop table if exists public.booking_payments, public.booking_settings;
--   drop function if exists public.booking_problem_by_id(uuid), public.booking_problem(public.bookings), public.utr_in_use(text, uuid),
--     public.booking_payments_utr_guard(), public.ask_booking_advance(uuid, bigint, bigint),
--     public.submit_booking_payment(text, text), public.verify_booking_payment(uuid, text),
--     public.reject_booking_payment(uuid, text, text);
--   alter table public.bookings drop column if exists rooms, drop column if exists nights,
--     drop column if exists pay_token, drop column if exists advance_due_paise;

-- ── Bookings: rooms, nights, the advance asked for ────────────────────────
alter table public.bookings
  add column if not exists rooms int constraint bookings_rooms_check check (rooms between 1 and 500),
  add column if not exists nights int constraint bookings_nights_check check (nights between 1 and 30),
  add column if not exists pay_token text constraint bookings_pay_token_key unique,
  add column if not exists advance_due_paise bigint constraint bookings_advance_due_check check (advance_due_paise > 0);

-- Room enquiries so far carry their numbers in the first line of the message:
-- "Rooms: 2 · Nights: 3 · Check-out: 2026-12-20". The message is left as it is.
update public.bookings b set
  rooms = (regexp_match(b.message, '^Rooms: (\d{1,2}) · Nights: (\d{1,2}) '))[1]::int,
  nights = (regexp_match(b.message, '^Rooms: (\d{1,2}) · Nights: (\d{1,2}) '))[2]::int
where b.event_type = 'rooms' and b.rooms is null and b.nights is null
  and b.message ~ '^Rooms: ([1-9]|1\d|2[0-4]) · Nights: ([1-9]|[12]\d|30) ';

alter table public.bookings drop constraint if exists bookings_rooms_only;
alter table public.bookings add constraint bookings_rooms_only
  check (event_type = 'rooms' or (rooms is null and nights is null));

-- ── Office settings: number of rooms, usual rates (null = not set) ────────
-- Its own table, not trust_settings: those are readable by the public site,
-- and the committee does not show the rent.
create table if not exists public.booking_settings (
  id int primary key default 1 check (id = 1),
  rooms_total int not null default 24 check (rooms_total between 1 and 500),
  hall_full_paise bigint check (hall_full_paise > 0),
  hall_half_paise bigint check (hall_half_paise > 0),
  room_night_paise bigint check (room_night_paise > 0),
  advance_percent int check (advance_percent between 1 and 100),
  updated_at timestamptz not null default now()
);
insert into public.booking_settings (id) values (1) on conflict do nothing;

-- ── Can this booking be held? null = yes, else the reason ─────────────────
create or replace function public.booking_problem(b public.bookings) returns text
language plpgsql stable set search_path = public as $$
declare v_total int;
begin
  if b.event_type = 'rooms' then
    if b.rooms is null or b.nights is null then return 'ROOMS_REQUIRED'; end if;
    select rooms_total into v_total from public.booking_settings where id = 1;
    if exists (
      select 1 from generate_series(0, b.nights - 1) n
      where b.rooms + coalesce((
        select sum(o.rooms) from public.bookings o
        where o.id <> b.id and o.status = 'confirmed' and o.event_type = 'rooms'
          and b.date + n >= o.date and b.date + n < o.date + o.nights
      ), 0) > coalesce(v_total, 24)
    ) then return 'ROOMS_FULL'; end if;
    return null;
  end if;

  if b.hall is null then return 'HALL_REQUIRED'; end if;
  if exists (
    select 1 from public.bookings o
    where o.id <> b.id and o.status = 'confirmed' and o.date = b.date and o.event_type <> 'rooms'
      -- A confirmed hall booking left without a hall (from before 0018) holds this hall too.
      and (o.hall = b.hall or o.hall is null)
      and (o.slot = 'full' or b.slot = 'full' or o.slot = b.slot)
  ) then return 'BOOKING_CONFLICT'; end if;
  return null;
end $$;

-- The same by id, for the customer's page.
create or replace function public.booking_problem_by_id(p_id uuid) returns text
language sql stable set search_path = public as $$
  select public.booking_problem(b) from public.bookings b where b.id = p_id
$$;

create or replace function public.bookings_no_clash() returns trigger
language plpgsql set search_path = public as $$
declare v_problem text;
begin
  if new.status <> 'confirmed' then return new; end if;
  -- Room stays overlap across dates, so they share one lock; halls lock their date.
  perform pg_advisory_xact_lock(hashtext(case when new.event_type = 'rooms' then 'booking:rooms' else 'booking:' || new.date::text end));
  v_problem := public.booking_problem(new);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = 'P0001',
      hint = case v_problem
        when 'HALL_REQUIRED' then 'Choose the hall (ground floor or basement) before confirming.'
        when 'ROOMS_REQUIRED' then 'Enter the number of rooms and nights before confirming.'
        when 'ROOMS_FULL' then 'Not enough rooms are free on every night of the stay.'
        else 'That hall is already confirmed for another booking on this date and slot.' end;
  end if;
  return new;
end $$;

drop trigger if exists bookings_no_clash on public.bookings;
create trigger bookings_no_clash before insert or update of status, date, slot, hall, event_type, rooms, nights on public.bookings
  for each row execute function public.bookings_no_clash();

-- ── Advance payments ──────────────────────────────────────────────────────
create table if not exists public.booking_payments (
  id uuid primary key default gen_random_uuid(),
  -- restrict: a booking somebody paid for is cancelled, not deleted.
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  payment_ref text not null check (payment_ref ~ '^\d{12}$'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  reject_reason text,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'rejected' or coalesce(trim(reject_reason), '') <> '')
);
create index if not exists booking_payments_booking_idx on public.booking_payments (booking_id, created_at desc);
-- One payment waiting to be checked per booking.
create unique index if not exists booking_payments_one_pending on public.booking_payments (booking_id) where status = 'pending';

-- ── One UTR, one live payment, whatever it paid for ───────────────────────
-- p_self is the row being written (ids are uuids, so one never matches another table's row).
create or replace function public.utr_in_use(p_ref text, p_self uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from public.donations d
                 where d.id <> p_self and d.source = 'upi_manual' and d.status in ('pending', 'verified') and trim(d.payment_ref) = trim(p_ref))
      or exists (select 1 from public.membership_applications a
                 where a.id <> p_self and a.payment_source = 'upi_manual' and a.status in ('pending_approval', 'approved') and trim(a.payment_ref) = trim(p_ref))
      or exists (select 1 from public.booking_payments b
                 where b.id <> p_self and b.status in ('pending', 'verified') and b.payment_ref = trim(p_ref))
$$;

create or replace function public.donations_utr_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.source = 'upi_manual' and new.status in ('pending', 'verified') and coalesce(trim(new.payment_ref), '') <> '' then
    perform pg_advisory_xact_lock(hashtext('utr:' || trim(new.payment_ref)));
    if public.utr_in_use(new.payment_ref, new.id) then
      raise exception 'DUPLICATE_UTR' using errcode = 'P0001', hint = 'This UTR is already used by another payment.';
    end if;
  end if;
  return new;
end $$;

create or replace function public.applications_utr_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.payment_source = 'upi_manual' and new.status in ('pending_approval', 'approved') and coalesce(trim(new.payment_ref), '') <> '' then
    perform pg_advisory_xact_lock(hashtext('utr:' || trim(new.payment_ref)));
    if public.utr_in_use(new.payment_ref, new.id) then
      raise exception 'DUPLICATE_UTR' using errcode = 'P0001', hint = 'This UTR is already used by another payment.';
    end if;
  end if;
  return new;
end $$;

create or replace function public.booking_payments_utr_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status in ('pending', 'verified') then
    perform pg_advisory_xact_lock(hashtext('utr:' || new.payment_ref));
    if public.utr_in_use(new.payment_ref, new.id) then
      raise exception 'DUPLICATE_UTR' using errcode = 'P0001', hint = 'This UTR is already used by another payment.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists booking_payments_utr_guard on public.booking_payments;
create trigger booking_payments_utr_guard before insert or update of status, payment_ref on public.booking_payments
  for each row execute function public.booking_payments_utr_guard();

-- ── The office asks for an advance ────────────────────────────────────────
-- Records the agreed rent and the total advance wanted, makes the private link
-- on first use, and moves an enquiry to tentative. Refused when the hall or
-- rooms are not free, so nobody is asked to pay for a date that is gone.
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
  v_problem := public.booking_problem(b);
  if v_problem is not null then raise exception '%', v_problem; end if;
  update public.bookings set
    amount_paise = p_amount, advance_due_paise = p_due,
    pay_token = coalesce(pay_token, encode(extensions.gen_random_bytes(16), 'hex')),
    status = case when status = 'enquiry' then 'tentative' else status end
  where id = p_id returning * into b;
  return b;
end $$;

-- ── The customer enters the UTR (by the private link) ─────────────────────
-- The amount is what is still due, never what the browser says. It does not
-- check that the date is still free: the money has left the customer's account
-- by now, so the office must hear about it either way.
create or replace function public.submit_booking_payment(p_token text, p_ref text) returns public.booking_payments
language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_left bigint; p public.booking_payments;
begin
  select * into b from public.bookings where pay_token = p_token for update;
  if not found then raise exception 'BOOKING_CLOSED'; end if;
  if b.status not in ('tentative', 'confirmed') then raise exception 'BOOKING_CLOSED'; end if;
  if exists (select 1 from public.booking_payments where booking_id = b.id and status = 'pending') then raise exception 'PAYMENT_PENDING'; end if;
  v_left := coalesce(b.advance_due_paise, 0) - coalesce(b.advance_paise, 0);
  if v_left <= 0 then raise exception 'ADVANCE_ALREADY_PAID'; end if;
  insert into public.booking_payments (booking_id, amount_paise, payment_ref) values (b.id, v_left, trim(p_ref)) returning * into p;
  return p;
end $$;

-- ── The office checks it against the bank statement ───────────────────────
-- Idempotent: verifying twice adds the money once.
create or replace function public.verify_booking_payment(p_id uuid, p_actor text) returns public.booking_payments
language plpgsql security definer set search_path = public as $$
declare p public.booking_payments; v_booking uuid;
begin
  -- Booking first, then payment: the same lock order as the functions above.
  select booking_id into v_booking from public.booking_payments where id = p_id;
  if not found then raise exception 'Payment not found'; end if;
  perform 1 from public.bookings where id = v_booking for update;
  select * into p from public.booking_payments where id = p_id for update;
  if p.status = 'verified' then return p; end if;
  if p.status <> 'pending' then raise exception 'PAYMENT_DECIDED'; end if;
  update public.booking_payments set status = 'verified', decided_by = p_actor, decided_at = now() where id = p_id returning * into p;
  update public.bookings set advance_paise = coalesce(advance_paise, 0) + p.amount_paise where id = p.booking_id;
  return p;
end $$;

create or replace function public.reject_booking_payment(p_id uuid, p_actor text, p_reason text) returns public.booking_payments
language plpgsql security definer set search_path = public as $$
declare p public.booking_payments;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.booking_payments set status = 'rejected', reject_reason = trim(p_reason), decided_by = p_actor, decided_at = now()
  where id = p_id and status = 'pending' returning * into p;
  if not found then raise exception 'PAYMENT_DECIDED'; end if;
  return p;
end $$;

-- ── Security: server only, like every other table and function ────────────
alter table public.booking_settings enable row level security;
alter table public.booking_payments enable row level security;
revoke all on public.booking_settings, public.booking_payments from anon, authenticated;
grant all on public.booking_settings, public.booking_payments to service_role;
revoke execute on function public.ask_booking_advance(uuid, bigint, bigint), public.submit_booking_payment(text, text),
  public.verify_booking_payment(uuid, text), public.reject_booking_payment(uuid, text, text),
  public.booking_problem(public.bookings), public.booking_problem_by_id(uuid), public.utr_in_use(text, uuid) from public, anon, authenticated;
grant execute on function public.ask_booking_advance(uuid, bigint, bigint), public.submit_booking_payment(text, text),
  public.verify_booking_payment(uuid, text), public.reject_booking_payment(uuid, text, text),
  public.booking_problem(public.bookings), public.booking_problem_by_id(uuid), public.utr_in_use(text, uuid) to service_role;

drop trigger if exists booking_payments_changed on public.booking_payments;
create trigger booking_payments_changed after insert or update or delete on public.booking_payments
  for each statement execute function public.broadcast_change('bookings');
