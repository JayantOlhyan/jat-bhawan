-- Jat Bhawan, Najafgarh has two halls of 400 guests each (ground floor and
-- basement) and 24 guest rooms. A booking now records its hall:
--   'ground' | 'basement'  the hall booked (or, on an enquiry, the hall asked for)
--   null                   a guest-room booking (event_type 'rooms'), or a hall
--                          enquiry for either hall that the office has not yet
--                          given a hall
-- Clashes are per hall: the ground-floor hall and the basement hall can each
-- hold one confirmed booking for the same date and slot. A hall booking must
-- have its hall before it is confirmed. Guest-room bookings never clash, with
-- the halls or with each other (24 rooms are not one slot).
--
-- Numbered 0018 because 0017 is the member-approval messages migration
-- (written alongside this one). Safe to run twice.
--
-- Rollback (puts back the one-venue rule of 0001 + 0007):
--   drop trigger if exists bookings_no_clash on public.bookings;
--   create or replace function public.bookings_no_clash() returns trigger
--   language plpgsql set search_path = public as $$
--   begin
--     if new.status = 'confirmed' then
--       perform pg_advisory_xact_lock(hashtext('booking:' || new.date::text));
--       if exists (
--         select 1 from public.bookings b
--         where b.id <> new.id and b.status = 'confirmed' and b.date = new.date
--           and (b.slot = 'full' or new.slot = 'full' or b.slot = new.slot)
--       ) then
--         raise exception 'BOOKING_CONFLICT' using errcode = 'P0001',
--           hint = 'That date and slot is already confirmed for another booking.';
--       end if;
--     end if;
--     return new;
--   end $$;
--   create trigger bookings_no_clash before insert or update of status, date, slot on public.bookings
--     for each row execute function public.bookings_no_clash();
--   alter table public.bookings drop constraint if exists bookings_rooms_no_hall;
--   alter table public.bookings drop column if exists hall;
-- (The old rule refuses a second confirmed booking on a date and slot, so roll
-- back only while no date has both halls confirmed.)

alter table public.bookings
  add column if not exists hall text constraint bookings_hall_check check (hall in ('ground', 'basement'));

-- Before this change there was one venue, so any confirmed or tentative hall
-- booking was for the hall that existed then: the ground floor. (The old rule
-- allowed only one confirmed booking per date and slot, so this cannot create
-- a clash.) Enquiries keep no hall: the office chooses one when it confirms.
update public.bookings set hall = 'ground'
where hall is null and event_type <> 'rooms' and status in ('confirmed', 'tentative');

alter table public.bookings drop constraint if exists bookings_rooms_no_hall;
alter table public.bookings add constraint bookings_rooms_no_hall check (event_type <> 'rooms' or hall is null);

create or replace function public.bookings_no_clash() returns trigger
language plpgsql set search_path = public as $$
begin
  -- Guest rooms are not a hall: they never clash and need no hall.
  if new.status <> 'confirmed' or new.event_type = 'rooms' then
    return new;
  end if;
  if new.hall is null then
    raise exception 'HALL_REQUIRED' using errcode = 'P0001',
      hint = 'Choose the hall (ground floor or basement) before confirming.';
  end if;
  perform pg_advisory_xact_lock(hashtext('booking:' || new.date::text));
  if exists (
    select 1 from public.bookings b
    where b.id <> new.id and b.status = 'confirmed' and b.date = new.date
      and b.event_type <> 'rooms'
      -- A confirmed hall booking without a hall cannot be made any more; one
      -- left from before is treated as holding this hall too.
      and (b.hall = new.hall or b.hall is null)
      and (b.slot = 'full' or new.slot = 'full' or b.slot = new.slot)
  ) then
    raise exception 'BOOKING_CONFLICT' using errcode = 'P0001',
      hint = 'That hall is already confirmed for another booking on this date and slot.';
  end if;
  return new;
end $$;

drop trigger if exists bookings_no_clash on public.bookings;
create trigger bookings_no_clash before insert or update of status, date, slot, hall, event_type on public.bookings
  for each row execute function public.bookings_no_clash();

-- Same lookups as before, now by date and hall.
create index if not exists bookings_date_hall_idx on public.bookings (date, hall) where status = 'confirmed';
