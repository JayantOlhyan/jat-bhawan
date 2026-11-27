-- Jat Bhawan Najafgarh — initial schema
-- Money is always integer paise (int8). Never float.
-- Public (anon) access is ONLY through the security-barrier views at the bottom.
-- All writes happen server-side with the service role (Server Actions / webhooks).

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- ───────────────────────── enums ─────────────────────────
create type donation_display as enum ('full','hide_amount','anonymous');
create type pay_source      as enum ('online','cash','cheque','upi_manual','legacy');
create type pay_status      as enum ('created','pending','verified','failed','refunded','void');
create type pay_purpose     as enum ('donation','booking','membership');
create type resource_kind   as enum ('hall','room');
create type booking_slot    as enum ('full','morning','evening','night');
create type booking_status  as enum ('enquiry','hold','tentative','confirmed','rejected','cancelled','expired');
create type member_type     as enum ('life','general','founder','honorary');
create type application_status as enum ('draft','pending_payment','pending_approval','approved','rejected');
create type admin_role      as enum ('super','approver','viewer');

-- ───────────────────────── helpers ─────────────────────────
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- Indian financial year, e.g. 2026-11-27 → '2026-27'
create or replace function fy_of(ts timestamptz) returns text language sql immutable as $$
  select case when extract(month from ts at time zone 'Asia/Kolkata') >= 4
    then extract(year from ts at time zone 'Asia/Kolkata')::int || '-' || lpad(((extract(year from ts at time zone 'Asia/Kolkata')::int + 1) % 100)::text, 2, '0')
    else (extract(year from ts at time zone 'Asia/Kolkata')::int - 1) || '-' || lpad((extract(year from ts at time zone 'Asia/Kolkata')::int % 100)::text, 2, '0')
  end $$;

-- ───────────────────────── admins & audit ─────────────────────────
create table admins (
  user_id uuid primary key,              -- = auth.users.id
  email text not null unique,
  role admin_role not null default 'viewer',
  created_at timestamptz not null default now()
);

create or replace function is_admin(min_role admin_role default 'viewer') returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from admins a where a.user_id = auth.uid()
      and case min_role when 'viewer' then true
                        when 'approver' then a.role in ('approver','super')
                        when 'super' then a.role = 'super' end)
$$;

create table audit_log (
  id bigserial primary key,
  actor text,                             -- admin email, 'webhook', 'system'
  table_name text not null,
  row_id text not null,
  action text not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

create or replace function audit_trigger() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(actor, table_name, row_id, action, before, after)
  values (coalesce(current_setting('app.actor', true), 'system'), tg_table_name,
          coalesce(to_jsonb(coalesce(new, old))->>'id', to_jsonb(coalesce(new, old))->>'user_id', '?'),
          lower(tg_op),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- ───────────────────────── settings & CMS ─────────────────────────
create table trust_settings (
  id int primary key default 1 check (id = 1),
  name_hi text not null default '', name_en text not null default '',
  reg_no text not null default '',
  address_hi text not null default '', address_en text not null default '',
  pan text, has_80g boolean not null default false, reg_80g_no text, reg_80g_valid_till date,
  phone text not null default '', email text not null default '',
  receipt_prefix text not null default 'JBN',
  upi_id text, upi_qr_path text,
  gateway_mode text not null default 'upi_manual' check (gateway_mode in ('razorpay','upi_manual')),
  signature_path text, seal_path text,
  booking_hold_minutes int not null default 15,
  updated_at timestamptz not null default now()
);
insert into trust_settings(id) values (1);

-- Free-form bilingual page content, edited from admin. key e.g. 'home.hero.title'
create table page_content (
  key text primary key,
  body_hi text not null default '', body_en text not null default '',
  updated_at timestamptz not null default now()
);

create table media (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,             -- storage path in bucket 'public-media'
  alt_hi text, alt_en text,
  tag text,                              -- 'hall','room','gallery','invite',...
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Digital invitation page(s)
create table invitations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_hi text not null, title_en text not null,
  body_hi text not null default '', body_en text not null default '',
  event_at timestamptz not null,
  venue_hi text not null default '', venue_en text not null default '',
  map_url text, cover_path text,
  is_published boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── payments (shared ledger) ─────────────────────────
create table payments (
  id uuid primary key default gen_random_uuid(),
  purpose pay_purpose not null,
  amount_paise int8 not null check (amount_paise > 0 and amount_paise <= 100000000), -- ≤ ₹10L
  currency text not null default 'INR' check (currency = 'INR'),
  source pay_source not null,
  status pay_status not null default 'created',
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  utr_or_cheque_no text,
  refund_id text, refunded_paise int8 not null default 0,
  payer_name text not null, payer_mobile text not null, payer_email text,
  paid_at timestamptz,
  created_by text,                        -- admin email for offline entries
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on payments(status, created_at);

-- ───────────────────────── donations ─────────────────────────
create table funds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_hi text not null, name_en text not null,
  description_hi text, description_en text,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table tiers (
  id uuid primary key default gen_random_uuid(),
  name_hi text not null, name_en text not null,
  min_amount_paise int8 not null,
  sort_order int not null default 0
);

create table donations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid unique references payments(id),  -- null only for legacy imports
  fund_id uuid not null references funds(id),
  amount_paise int8 not null check (amount_paise > 0),
  donor_name text not null, donor_name_hi text,
  donor_father_name text not null default '',
  donor_village text not null default '',
  donor_gotra text,
  donor_mobile text not null default '',
  donor_email text,
  donor_pan_enc bytea,                     -- pgp_sym_encrypt, key held server-side
  display donation_display not null default 'full',
  source pay_source not null,
  status pay_status not null default 'created',
  receipt_no text unique, receipt_fy text,
  receipt_path text, certificate_path text, certificate_code text unique,
  void_reason text,
  donated_at timestamptz not null default now(),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'void' or void_reason is not null)
);
create index on donations(status, donated_at desc);

create table receipt_sequences (
  fy text primary key,
  prefix text not null,
  last_no int not null default 0
);

-- Gap-free receipt allocation. Call inside the verify transaction.
create or replace function allocate_receipt(p_at timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare v_fy text := fy_of(p_at); v_prefix text; v_no int;
begin
  select receipt_prefix into v_prefix from trust_settings where id = 1;
  insert into receipt_sequences(fy, prefix) values (v_fy, v_prefix) on conflict (fy) do nothing;
  update receipt_sequences set last_no = last_no + 1 where fy = v_fy returning last_no into v_no;
  return v_prefix || '/' || v_fy || '/' || lpad(v_no::text, 4, '0');
end $$;

-- Idempotent: verifies a donation once; repeated calls return the same receipt.
create or replace function verify_donation(p_donation uuid, p_ref text default null)
returns donations language plpgsql security definer set search_path = public as $$
declare d donations;
begin
  select * into d from donations where id = p_donation for update;
  if not found then raise exception 'donation % not found', p_donation; end if;
  if d.status = 'verified' then return d; end if;
  if d.status in ('void','refunded') then raise exception 'donation % is %', p_donation, d.status; end if;
  update donations set status = 'verified', verified_at = now(),
         receipt_no = allocate_receipt(d.donated_at), receipt_fy = fy_of(d.donated_at),
         certificate_code = encode(gen_random_bytes(6), 'hex')
   where id = p_donation returning * into d;
  if d.payment_id is not null then
    update payments set status = 'verified', paid_at = coalesce(paid_at, now()),
           razorpay_payment_id = coalesce(razorpay_payment_id, case when source='online' then p_ref end),
           utr_or_cheque_no = coalesce(utr_or_cheque_no, case when source<>'online' then p_ref end)
     where id = d.payment_id;
  end if;
  return d;
end $$;

-- ───────────────────────── halls, rooms, bookings ─────────────────────────
create table resources (
  id uuid primary key default gen_random_uuid(),
  kind resource_kind not null,
  slug text not null unique,
  name_hi text not null, name_en text not null,
  description_hi text, description_en text,
  capacity int,                             -- guests (hall) / persons per room
  units int not null default 1 check (units >= 1), -- number of identical rooms of this type
  facilities_hi text[] not null default '{}', facilities_en text[] not null default '{}',
  rules_hi text, rules_en text,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table resource_media (
  resource_id uuid references resources(id) on delete cascade,
  media_id uuid references media(id) on delete cascade,
  sort_order int not null default 0,
  primary key (resource_id, media_id)
);

create table rates (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references resources(id) on delete cascade,
  slot booking_slot not null,               -- rooms use 'night'
  amount_paise int8 not null check (amount_paise >= 0),
  advance_percent int not null default 50 check (advance_percent between 0 and 100),
  deposit_paise int8 not null default 0,
  valid_from date, valid_to date,           -- null = always
  label_hi text, label_en text
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  booking_no text unique,
  resource_id uuid not null references resources(id),
  date_from date not null,
  date_to date not null,                    -- inclusive; halls: same day
  slot booking_slot not null,
  units int not null default 1 check (units >= 1),
  status booking_status not null default 'enquiry',
  hold_expires_at timestamptz,
  total_paise int8 not null default 0,
  advance_paise int8 not null default 0,
  payment_id uuid references payments(id),
  name text not null, mobile text not null, email text,
  event_type text, guests int, message text,
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (date_to >= date_from)
);
create index on bookings(resource_id, date_from, date_to);

-- Statuses that occupy capacity
create or replace function booking_blocks(s booking_status) returns boolean language sql immutable as $$
  select s in ('hold','tentative','confirmed') $$;

-- Overlapping slots: 'full' clashes with morning/evening; same slot clashes.
create or replace function slots_clash(a booking_slot, b booking_slot) returns boolean language sql immutable as $$
  select a = b or a = 'full' or b = 'full' $$;

-- Capacity check for both halls (units=1) and rooms (units=N). Runs with the row locked.
create or replace function check_booking_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare cap int; used int;
begin
  if not booking_blocks(new.status) then return new; end if;
  if new.status = 'hold' and new.hold_expires_at is null then
    raise exception 'hold needs hold_expires_at';
  end if;
  select units into cap from resources where id = new.resource_id for update;  -- serialises bookings per resource
  select coalesce(max(day_used), 0) into used from (
    select d::date, sum(b.units) as day_used
      from bookings b, generate_series(new.date_from, new.date_to, interval '1 day') d
     where b.resource_id = new.resource_id and b.id <> new.id
       and booking_blocks(b.status)
       and (b.status <> 'hold' or b.hold_expires_at > now())
       and d::date between b.date_from and b.date_to
       and slots_clash(b.slot, new.slot)
     group by d::date) x;
  if used + new.units > cap then
    raise exception 'BOOKING_CONFLICT' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger bookings_capacity before insert or update of status, date_from, date_to, slot, units, resource_id
  on bookings for each row execute function check_booking_capacity();

create or replace function expire_holds() returns int language sql security definer set search_path = public as $$
  with x as (update bookings set status = 'expired'
              where status = 'hold' and hold_expires_at <= now() returning 1)
  select count(*)::int from x $$;

-- ───────────────────────── membership ─────────────────────────
create table membership_plans (
  id uuid primary key default gen_random_uuid(),
  member_type member_type not null,
  name_hi text not null, name_en text not null,
  fee_paise int8 not null check (fee_paise >= 0),
  validity_months int,                      -- null = lifetime
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table members (
  id uuid primary key default gen_random_uuid(),
  member_no text unique,
  name text not null, name_hi text,
  father_name text not null default '',
  gotra text not null default '', village text not null default '',
  member_type member_type not null,
  photo_path text,
  phone text, phone_public boolean not null default false,
  email text,
  consent_display boolean not null default false,
  consent_recorded_at timestamptz, consent_method text,
  valid_till date,
  card_path text, card_code text unique,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table member_sequences (id int primary key default 1 check (id = 1), last_no int not null default 0);
insert into member_sequences values (1, 0);

create table membership_applications (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references membership_plans(id),
  status application_status not null default 'pending_payment',
  name text not null, name_hi text,
  father_name text not null, gotra text, village text not null,
  dob date, address text, phone text not null, email text,
  photo_path text, proposer_name text,
  consent_display boolean not null default false,
  payment_id uuid references payments(id),
  decided_by text, decided_at timestamptz, reject_reason text,
  member_id uuid references members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'rejected' or reject_reason is not null)
);

-- Approve: creates the member, assigns member number. Idempotent.
create or replace function approve_application(p_app uuid, p_actor text)
returns members language plpgsql security definer set search_path = public as $$
declare a membership_applications; p membership_plans; m members; v_no int;
begin
  select * into a from membership_applications where id = p_app for update;
  if a.status = 'approved' then select * into m from members where id = a.member_id; return m; end if;
  if a.status <> 'pending_approval' then raise exception 'application is %', a.status; end if;
  select * into p from membership_plans where id = a.plan_id;
  update member_sequences set last_no = last_no + 1 where id = 1 returning last_no into v_no;
  insert into members(member_no, name, name_hi, father_name, gotra, village, member_type, photo_path,
                      phone, email, consent_display, consent_recorded_at, consent_method, valid_till, card_code)
  values ('JBN-M-' || lpad(v_no::text, 4, '0'), a.name, a.name_hi, a.father_name, coalesce(a.gotra,''), a.village,
          p.member_type, a.photo_path, a.phone, a.email, a.consent_display,
          case when a.consent_display then a.created_at end, case when a.consent_display then 'online_form' end,
          case when p.validity_months is not null then (current_date + make_interval(months => p.validity_months))::date end,
          encode(gen_random_bytes(6), 'hex'))
  returning * into m;
  update membership_applications set status = 'approved', decided_by = p_actor, decided_at = now(), member_id = m.id
   where id = p_app;
  return m;
end $$;

-- ───────────────────────── committee ─────────────────────────
create table committee_terms (
  id uuid primary key default gen_random_uuid(),
  label text not null, start_year int, end_year int,
  is_current boolean not null default false
);
create unique index one_current_term on committee_terms(is_current) where is_current;

create table committee_members (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references committee_terms(id) on delete cascade,
  post_hi text not null, post_en text not null, post_rank int not null default 100,
  name text not null, name_hi text, father_name text not null default '',
  photo_path text, phone text, phone_public boolean not null default false
);

-- ───────────────────────── triggers ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['payments','donations','bookings','members','membership_applications','trust_settings','page_content','invitations'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
  foreach t in array array['payments','donations','bookings','members','membership_applications','committee_members','rates','resources','funds','tiers','trust_settings','admins'] loop
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function audit_trigger()', t, t);
  end loop;
end $$;

-- ───────────────────────── public views (the ONLY anon surface) ─────────────────────────
create view public_donations with (security_barrier) as
select d.id, d.fund_id,
       case when d.display = 'hide_amount' then null else d.amount_paise end as amount_paise,
       case when d.display = 'anonymous' then null else d.donor_name end as donor_name,
       case when d.display = 'anonymous' then null else d.donor_name_hi end as donor_name_hi,
       case when d.display = 'anonymous' then null else d.donor_father_name end as donor_father_name,
       case when d.display = 'anonymous' then null else d.donor_village end as donor_village,
       d.display = 'anonymous' as anonymous,
       d.donated_at, fy_of(d.donated_at) as fy
  from donations d where d.status = 'verified';

create view public_members with (security_barrier) as
select id, member_no, name, name_hi, father_name, gotra, village, member_type, photo_path,
       case when phone_public then phone end as phone, sort_order
  from members where is_active and consent_display;

create view public_committee with (security_barrier) as
select c.id, c.term_id, t.label as term_label, t.is_current, c.post_hi, c.post_en, c.post_rank,
       c.name, c.name_hi, c.father_name, c.photo_path, case when c.phone_public then c.phone end as phone
  from committee_members c join committee_terms t on t.id = c.term_id;

create view public_availability with (security_barrier) as
select resource_id, date_from, date_to, slot, units,
       case when status = 'confirmed' then 'confirmed' else 'tentative' end as status
  from bookings
 where booking_blocks(status) and (status <> 'hold' or hold_expires_at > now()) and date_to >= current_date;

create view public_trust as
select name_hi, name_en, reg_no, address_hi, address_en, has_80g, reg_80g_no, phone, email, upi_id, upi_qr_path, gateway_mode
  from trust_settings where id = 1;

-- Certificate / member card verification by code (QR)
create view public_verifications with (security_barrier) as
select 'certificate'::text as kind, certificate_code as code, receipt_no as ref,
       case when display = 'anonymous' then null else donor_name end as name, donated_at as at
  from donations where status = 'verified' and certificate_code is not null
union all
select 'member', card_code, member_no, name, created_at from members where is_active and card_code is not null;

-- ───────────────────────── RLS ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['admins','audit_log','trust_settings','page_content','media','invitations','payments','funds','tiers',
    'donations','receipt_sequences','resources','resource_media','rates','bookings','membership_plans','members',
    'member_sequences','membership_applications','committee_terms','committee_members'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy admin_read on %I for select to authenticated using (is_admin(''viewer''))', t);
  end loop;
end $$;

-- Public-readable catalogue tables (no personal data)
create policy anon_read on funds for select to anon, authenticated using (is_active);
create policy anon_read on tiers for select to anon, authenticated using (true);
create policy anon_read on resources for select to anon, authenticated using (is_active);
create policy anon_read on resource_media for select to anon, authenticated using (true);
create policy anon_read on rates for select to anon, authenticated using (true);
create policy anon_read on media for select to anon, authenticated using (true);
create policy anon_read on page_content for select to anon, authenticated using (true);
create policy anon_read on membership_plans for select to anon, authenticated using (is_active);
create policy anon_read on invitations for select to anon, authenticated using (is_published);

-- Views run as owner; grant read to anon. Tables with personal data have NO anon policy.
grant select on public_donations, public_members, public_committee, public_availability, public_trust, public_verifications to anon, authenticated;
revoke all on function verify_donation(uuid, text), approve_application(uuid, text), allocate_receipt(timestamptz), expire_holds() from public, anon, authenticated;

-- Realtime ticker: broadcast-safe table fed by trigger (no personal fields).
create table ticker_events (
  id bigserial primary key,
  donation_id uuid not null,
  created_at timestamptz not null default now()
);
alter table ticker_events enable row level security;
create policy anon_read on ticker_events for select to anon, authenticated using (true);
create or replace function push_ticker() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'verified' and (old.status is distinct from 'verified') then
    insert into ticker_events(donation_id) values (new.id);
  end if;
  return new;
end $$;
create trigger donations_ticker after insert or update of status on donations for each row execute function push_ticker();
