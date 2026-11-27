-- Booking numbers, membership rejection, gateway action log, seed data, storage buckets.

-- Booking numbers: JBN-B-2026-0001 (per calendar year of creation)
create table booking_sequences (yr int primary key, last_no int not null default 0);
alter table booking_sequences enable row level security;
create policy admin_read on booking_sequences for select to authenticated using (is_admin('viewer'));

create or replace function set_booking_no() returns trigger language plpgsql security definer set search_path = public as $$
declare v_yr int := extract(year from now() at time zone 'Asia/Kolkata')::int; v_no int;
begin
  if new.booking_no is null then
    insert into booking_sequences(yr) values (v_yr) on conflict (yr) do nothing;
    update booking_sequences set last_no = last_no + 1 where yr = v_yr returning last_no into v_no;
    new.booking_no := 'JBN-B-' || v_yr || '-' || lpad(v_no::text, 4, '0');
  end if;
  return new;
end $$;
create trigger bookings_number before insert on bookings for each row execute function set_booking_no();

-- Reject an application (refund handled by the app once payments exist).
create or replace function reject_application(p_app uuid, p_actor text, p_reason text)
returns membership_applications language plpgsql security definer set search_path = public as $$
declare a membership_applications;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason required'; end if;
  update membership_applications
     set status = 'rejected', reject_reason = trim(p_reason), decided_by = p_actor, decided_at = now()
   where id = p_app and status in ('pending_payment','pending_approval')
  returning * into a;
  if not found then raise exception 'application cannot be rejected'; end if;
  return a;
end $$;
revoke all on function reject_application(uuid, text, text) from public, anon, authenticated;

-- membership_applications needs an audit trail too (already), and members need card_code on manual adds.
create or replace function set_card_code() returns trigger language plpgsql as $$
begin
  if new.card_code is null then new.card_code := encode(gen_random_bytes(6), 'hex'); end if;
  return new;
end $$;
create trigger members_card_code before insert on members for each row execute function set_card_code();

-- Manual member numbers for admin-added members
create or replace function next_member_no() returns text language plpgsql security definer set search_path = public as $$
declare v_no int;
begin
  update member_sequences set last_no = last_no + 1 where id = 1 returning last_no into v_no;
  return 'JBN-M-' || lpad(v_no::text, 4, '0');
end $$;
revoke all on function next_member_no() from public, anon, authenticated;

-- Public views need the new booking/room fields for availability by units
-- (public_availability already exposes resource_id, dates, slot, units, status).

-- Seed: funds, tiers, trust names (editable in admin)
insert into funds(slug, name_hi, name_en, sort_order) values
  ('general', 'सामान्य कोष', 'General Fund', 1),
  ('maintenance', 'भवन रखरखाव कोष', 'Bhawan Maintenance Fund', 2),
  ('education', 'शिक्षा सहायता कोष', 'Education Support Fund', 3)
on conflict (slug) do nothing;

insert into tiers(name_hi, name_en, min_amount_paise, sort_order) values
  ('संरक्षक', 'Patron', 10000000, 1),
  ('महादानी', 'Grand Donor', 5100000, 2),
  ('दानवीर', 'Benefactor', 2100000, 3),
  ('सहयोगी', 'Supporter', 1100000, 4),
  ('दानदाता', 'Donor', 0, 5);

update trust_settings set name_hi = 'जाट भवन ट्रस्ट, नजफगढ़', name_en = 'Jat Bhawan Trust, Najafgarh'
 where id = 1 and name_en = '';

-- Storage buckets (skipped where the storage schema doesn't exist, e.g. plain Postgres tests)
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('public-media', 'public-media', true) on conflict (id) do nothing;
    insert into storage.buckets (id, name, public) values ('private-docs', 'private-docs', false) on conflict (id) do nothing;
  end if;
end $$;

-- Realtime: the donor ticker listens for inserts on ticker_events (no personal data in that table).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table ticker_events;
  end if;
end $$;
