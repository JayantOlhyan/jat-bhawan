-- Online membership: plans, applications (with fee paid by UPI QR + UTR, or at
-- the office), approval into a member with a number and a card code, and a
-- private bucket for applicants' photos until they are approved.

-- ── Members: number, validity, card ───────────────────────────────────────
alter table public.members
  add column member_no text unique,
  add column email text,
  add column valid_till date,
  add column card_code text unique,
  add column consent_recorded_at timestamptz,
  add column consent_method text;

create table public.member_counters (
  id int primary key default 1 check (id = 1),
  last_no int not null default 0
);
insert into public.member_counters (id) values (1) on conflict do nothing;

-- JBN-M-0001, JBN-M-0002, … (prefix follows the receipt prefix in settings).
create or replace function public.next_member_no() returns text
language plpgsql security definer set search_path = public as $$
declare v_no int; v_prefix text;
begin
  update public.member_counters set last_no = last_no + 1 where id = 1 returning last_no into v_no;
  select receipt_prefix into v_prefix from public.trust_settings where id = 1;
  return coalesce(v_prefix, 'JBN') || '-M-' || lpad(v_no::text, 4, '0');
end $$;

-- Every member gets an unguessable card code (for the card page and the QR on it).
create or replace function public.members_card_code() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.card_code is null then new.card_code := encode(extensions.gen_random_bytes(8), 'hex'); end if;
  return new;
end $$;
create trigger members_card_code before insert on public.members
  for each row execute function public.members_card_code();
update public.members set card_code = encode(extensions.gen_random_bytes(8), 'hex') where card_code is null;

-- ── Plans ─────────────────────────────────────────────────────────────────
create table public.membership_plans (
  id text primary key default ('plan-' || substr(gen_random_uuid()::text, 1, 8)),
  member_type text not null check (member_type in ('life', 'general', 'founder', 'honorary')),
  name_hi text not null,
  name_en text not null,
  fee_paise bigint not null check (fee_paise >= 0),
  validity_months int check (validity_months is null or validity_months > 0), -- null = lifetime
  active boolean not null default true,
  sort_order int not null default 0
);

-- ── Applications ──────────────────────────────────────────────────────────
create table public.membership_applications (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.membership_plans(id),
  status text not null default 'pending_approval'
    check (status in ('pending_approval', 'approved', 'rejected')),
  name text not null,
  name_hi text,
  father_name text not null,
  gotra text not null default '',
  village text not null,
  address text not null default '',
  dob date,
  mobile text not null,
  email text,
  photo_path text,                       -- in the private "applications" bucket
  proposer_name text not null default '',
  consent_display boolean not null default false,
  fee_paise bigint not null check (fee_paise >= 0),   -- the plan's fee when they applied
  payment_source text check (payment_source in ('upi_manual', 'cash', 'online', 'none')),
  payment_ref text,
  decided_by text,
  decided_at timestamptz,
  reject_reason text,
  member_id uuid references public.members(id),
  created_at timestamptz not null default now(),
  check (status <> 'rejected' or coalesce(trim(reject_reason), '') <> ''),
  check (status <> 'approved' or member_id is not null)
);
create index membership_applications_status_idx on public.membership_applications (status, created_at desc);

-- One UTR = one live application (same rule as donations, migration 0008).
create or replace function public.applications_utr_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.payment_source = 'upi_manual' and new.status in ('pending_approval', 'approved')
     and coalesce(trim(new.payment_ref), '') <> '' then
    perform pg_advisory_xact_lock(hashtext('utr:' || trim(new.payment_ref)));
    if exists (
      select 1 from public.membership_applications a
      where a.id <> new.id and a.payment_source = 'upi_manual' and a.status in ('pending_approval', 'approved')
        and trim(a.payment_ref) = trim(new.payment_ref)
    ) or exists (
      select 1 from public.donations d
      where d.source = 'upi_manual' and d.status in ('pending', 'verified') and trim(d.payment_ref) = trim(new.payment_ref)
    ) then
      raise exception 'DUPLICATE_UTR' using errcode = 'P0001',
        hint = 'This UTR is already used by another payment.';
    end if;
  end if;
  return new;
end $$;
create trigger applications_utr_guard before insert or update of payment_source, status, payment_ref
  on public.membership_applications for each row execute function public.applications_utr_guard();

-- Approve: creates the member with the next number and a card code, in one
-- transaction. Idempotent: approving an approved application returns its member.
-- p_photo is the photo's public URL after the app copied it to the "site" bucket.
create or replace function public.approve_application(p_id uuid, p_actor text, p_photo text default null)
returns public.members
language plpgsql security definer set search_path = public as $$
declare a public.membership_applications; p public.membership_plans; m public.members;
begin
  select * into a from public.membership_applications where id = p_id for update;
  if not found then raise exception 'Application % not found', p_id; end if;
  if a.status = 'approved' then
    select * into m from public.members where id = a.member_id;
    return m;
  end if;
  if a.status <> 'pending_approval' then raise exception 'Cannot approve a % application', a.status; end if;
  select * into p from public.membership_plans where id = a.plan_id;

  insert into public.members (member_no, name, name_hi, father_name, gotra, village, member_type, photo,
                              phone, email, consent_display, consent_recorded_at, consent_method, valid_till)
  values (public.next_member_no(), a.name, a.name_hi, a.father_name, a.gotra, a.village, p.member_type, p_photo,
          a.mobile, a.email, a.consent_display,
          case when a.consent_display then a.created_at end,
          case when a.consent_display then 'online_form' end,
          case when p.validity_months is not null
               then ((now() at time zone 'Asia/Kolkata')::date + make_interval(months => p.validity_months))::date end)
  returning * into m;

  update public.membership_applications
     set status = 'approved', decided_by = p_actor, decided_at = now(), member_id = m.id
   where id = p_id;
  return m;
end $$;

create or replace function public.reject_application(p_id uuid, p_actor text, p_reason text)
returns public.membership_applications
language plpgsql security definer set search_path = public as $$
declare a public.membership_applications;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required to reject an application'; end if;
  update public.membership_applications
     set status = 'rejected', reject_reason = trim(p_reason), decided_by = p_actor, decided_at = now()
   where id = p_id and status = 'pending_approval'
  returning * into a;
  if not found then raise exception 'Cannot reject this application'; end if;
  return a;
end $$;

-- ── Security: RLS on, no policies (server-only), functions not callable by API roles
alter table public.member_counters enable row level security;
alter table public.membership_plans enable row level security;
alter table public.membership_applications enable row level security;
revoke execute on function public.next_member_no() from public, anon, authenticated;
revoke execute on function public.approve_application(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.reject_application(uuid, text, text) from public, anon, authenticated;
grant all on public.member_counters, public.membership_plans, public.membership_applications to service_role;
grant execute on function public.next_member_no(), public.approve_application(uuid, text, text),
  public.reject_application(uuid, text, text) to service_role;

create trigger membership_applications_changed after insert or update or delete on public.membership_applications
  for each statement execute function public.broadcast_change('membership');
create trigger membership_plans_changed after insert or update or delete on public.membership_plans
  for each statement execute function public.broadcast_change('membership');

-- ── Storage: private bucket for applicants' photos ────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('applications', 'applications', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Starting plans; fees are placeholders until the committee decides (editable in admin).
insert into public.membership_plans (id, member_type, name_hi, name_en, fee_paise, validity_months, active, sort_order) values
  ('plan-general', 'general', 'साधारण सदस्यता (1 वर्ष)', 'General membership (1 year)', 50000, 12, false, 1),
  ('plan-life', 'life', 'आजीवन सदस्यता', 'Life membership', 1100000, null, false, 2)
on conflict (id) do nothing;
