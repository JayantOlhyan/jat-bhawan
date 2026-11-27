-- Jat Bhawan, Najafgarh: production schema.
-- Money is integer paise (bigint). Every table has RLS on and NO policies for
-- anon/authenticated: the browser never reads tables directly. All access goes
-- through the Next.js server with the secret key, which checks admin sessions.

create extension if not exists pgcrypto;

-- ── Reference data ────────────────────────────────────────────────────────
create table public.funds (
  id text primary key default ('fund-' || substr(gen_random_uuid()::text, 1, 8)),
  slug text not null unique,
  name_hi text not null,
  name_en text not null,
  sort_order int not null default 0,
  active boolean not null default true
);

create table public.tiers (
  id text primary key default ('tier-' || substr(gen_random_uuid()::text, 1, 8)),
  name_hi text not null,
  name_en text not null,
  min_amount_paise bigint not null check (min_amount_paise >= 0),
  sort_order int not null default 0
);

create table public.trust_settings (
  id int primary key default 1 check (id = 1),
  name_hi text not null,
  name_en text not null,
  reg_no text not null default '',
  address_hi text not null default '',
  address_en text not null default '',
  has_80g boolean not null default false,
  receipt_prefix text not null default 'JBN' check (receipt_prefix ~ '^[A-Z0-9]+$'),
  phone text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  upi_id text not null default '',
  upi_manual boolean not null default false,
  signatory text not null default '',
  updated_at timestamptz not null default now()
);

-- ── Donations ─────────────────────────────────────────────────────────────
create table public.donations (
  id uuid primary key default gen_random_uuid(),
  fund_id text not null references public.funds(id),
  amount_paise bigint not null check (amount_paise > 0),
  donor_name text not null,
  donor_father_name text not null default '',
  donor_village text not null default '',
  donor_gotra text,
  donor_mobile text not null,
  donor_email text,
  donor_pan text,
  display text not null default 'full' check (display in ('full', 'hide_amount', 'anonymous')),
  source text not null check (source in ('online', 'cash', 'cheque', 'upi_manual', 'legacy')),
  status text not null check (status in ('created', 'pending', 'verified', 'failed', 'void')),
  receipt_no text unique,
  payment_ref text,
  gateway_order_id text unique,
  void_reason text,
  donated_at timestamptz not null default now(),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'void' or coalesce(trim(void_reason), '') <> ''),
  check (status not in ('verified') or receipt_no is not null)
);
create index donations_status_idx on public.donations (status, donated_at desc);
create index donations_donated_at_idx on public.donations (donated_at desc);

create table public.receipt_counters (
  prefix text not null,
  fy text not null,
  last_seq int not null default 0,
  primary key (prefix, fy)
);

-- Indian financial year label for a timestamp, in IST: 2026-27 for Apr 2026 – Mar 2027.
create or replace function public.fy_label(ts timestamptz) returns text
language sql immutable as $$
  select case
    when extract(month from ts at time zone 'Asia/Kolkata') >= 4
      then to_char(ts at time zone 'Asia/Kolkata', 'YYYY') || '-' ||
           lpad(((extract(year from ts at time zone 'Asia/Kolkata')::int + 1) % 100)::text, 2, '0')
    else (extract(year from ts at time zone 'Asia/Kolkata')::int - 1)::text || '-' ||
         lpad((extract(year from ts at time zone 'Asia/Kolkata')::int % 100)::text, 2, '0')
  end
$$;

-- Marks a donation verified and allocates the next receipt number for its FY,
-- in one transaction with a row lock on the counter: no gaps, no duplicates.
-- Idempotent: verifying an already-verified donation returns it unchanged.
create or replace function public.verify_donation(p_id uuid, p_payment_ref text default null)
returns public.donations
language plpgsql security definer set search_path = public as $$
declare
  d public.donations;
  v_prefix text;
  v_fy text;
  v_seq int;
begin
  select * into d from public.donations where id = p_id for update;
  if not found then raise exception 'Donation % not found', p_id; end if;
  if d.status = 'verified' then return d; end if;
  if d.status not in ('created', 'pending') then
    raise exception 'Cannot verify a % donation', d.status;
  end if;

  select receipt_prefix into v_prefix from public.trust_settings where id = 1;
  v_fy := public.fy_label(d.donated_at);

  insert into public.receipt_counters (prefix, fy, last_seq) values (v_prefix, v_fy, 0)
    on conflict do nothing;
  update public.receipt_counters set last_seq = last_seq + 1
    where prefix = v_prefix and fy = v_fy
    returning last_seq into v_seq;

  update public.donations set
    status = 'verified',
    verified_at = now(),
    payment_ref = coalesce(nullif(trim(p_payment_ref), ''), payment_ref),
    receipt_no = v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0')
  where id = p_id
  returning * into d;
  return d;
end $$;

-- ── People ────────────────────────────────────────────────────────────────
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_hi text,
  father_name text not null default '',
  gotra text not null default '',
  village text not null default '',
  member_type text not null default 'general' check (member_type in ('life', 'general', 'founder', 'honorary')),
  photo text,
  phone text,
  phone_public boolean not null default false,
  consent_display boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.committee (
  id uuid primary key default gen_random_uuid(),
  post_hi text not null,
  post_en text not null,
  post_rank int not null default 99,
  name text not null,
  name_hi text,
  father_name text not null default '',
  photo text,
  term_label text not null default '',
  phone text,
  phone_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- ── Hall bookings ─────────────────────────────────────────────────────────
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  slot text not null check (slot in ('full', 'morning', 'evening')),
  status text not null default 'enquiry' check (status in ('enquiry', 'tentative', 'confirmed', 'rejected', 'cancelled')),
  name text not null,
  mobile text not null,
  event_type text not null default '',
  guests int not null default 0 check (guests >= 0),
  message text not null default '',
  admin_note text not null default '',
  amount_paise bigint check (amount_paise is null or amount_paise >= 0),
  advance_paise bigint check (advance_paise is null or advance_paise >= 0),
  created_at timestamptz not null default now()
);
create index bookings_date_idx on public.bookings (date);

-- A confirmed booking may not overlap another confirmed one on the same date:
-- 'full' clashes with everything, 'morning' with 'morning', 'evening' with 'evening'.
create or replace function public.bookings_no_clash() returns trigger
language plpgsql as $$
begin
  if new.status = 'confirmed' then
    perform pg_advisory_xact_lock(hashtext('booking:' || new.date::text));
    if exists (
      select 1 from public.bookings b
      where b.id <> new.id and b.status = 'confirmed' and b.date = new.date
        and (b.slot = 'full' or new.slot = 'full' or b.slot = new.slot)
    ) then
      raise exception 'BOOKING_CONFLICT' using errcode = 'P0001',
        hint = 'That date and slot is already confirmed for another booking.';
    end if;
  end if;
  return new;
end $$;
create trigger bookings_no_clash before insert or update of status, date, slot on public.bookings
  for each row execute function public.bookings_no_clash();

-- ── Website content (admin-editable) ──────────────────────────────────────
-- Overrides for any UI string in messages/{hi,en}.json, keyed by dotted path.
create table public.site_content (
  locale text not null check (locale in ('hi', 'en')),
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (locale, key)
);

-- Photos shown on the gallery and hall pages. Captions live in site_content
-- under Gallery.photos.<id> like every other string.
create table public.photos (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  section text not null,
  src text not null,
  width int not null check (width > 0),
  height int not null check (height > 0),
  focus text,
  sort_order int not null default 0,
  visible boolean not null default true,
  on_hall_page boolean not null default false,
  created_at timestamptz not null default now()
);

-- ── Outgoing messages (receipts, booking confirmations) ───────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('receipt', 'booking_confirmed')),
  donation_id uuid references public.donations(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'sms')),
  to_number text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_ref text,
  error text,
  created_at timestamptz not null default now()
);
create index notifications_donation_idx on public.notifications (donation_id, created_at desc);

-- ── Row level security: on everywhere, no policies (server-only access) ───
alter table public.funds enable row level security;
alter table public.tiers enable row level security;
alter table public.trust_settings enable row level security;
alter table public.donations enable row level security;
alter table public.receipt_counters enable row level security;
alter table public.members enable row level security;
alter table public.committee enable row level security;
alter table public.bookings enable row level security;
alter table public.site_content enable row level security;
alter table public.photos enable row level security;
alter table public.notifications enable row level security;

revoke execute on function public.verify_donation(uuid, text) from public, anon, authenticated;

-- ── Live updates: broadcast a content-free "changed" ping per topic ───────
-- Browsers listen on the public Realtime channel "jb-changes" and refetch
-- through the server, so no row data ever goes over the channel.
create or replace function public.broadcast_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send('{}'::jsonb, tg_argv[0], 'jb-changes', false);
  return null;
end $$;
revoke execute on function public.broadcast_change() from public, anon, authenticated;

create trigger donations_changed after insert or update or delete on public.donations
  for each statement execute function public.broadcast_change('donations');
create trigger bookings_changed after insert or update or delete on public.bookings
  for each statement execute function public.broadcast_change('bookings');
create trigger members_changed after insert or update or delete on public.members
  for each statement execute function public.broadcast_change('members');
create trigger committee_changed after insert or update or delete on public.committee
  for each statement execute function public.broadcast_change('committee');
create trigger trust_changed after insert or update on public.trust_settings
  for each statement execute function public.broadcast_change('settings');

-- ── Storage: public bucket for photos uploaded in the admin ───────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site', 'site', true, 10485760, array['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
on conflict (id) do nothing;
