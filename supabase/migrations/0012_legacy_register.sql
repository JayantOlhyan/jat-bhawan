-- The printed donor register (nos. 235–466) was imported as "legacy" donations
-- dated 1 Apr 2025, because the register has no dates. Those rows are flagged
-- here so the site can tell them apart: they stay off the "latest donations"
-- ticker and out of the financial-year filter, and the donor wall says
-- "पुराना रजिस्टर / Old register" instead of the made-up date.
-- Safe to run twice.
--
-- Rollback:
--   drop index if exists public.donations_register_no_key;
--   alter table public.donations drop column if exists register_no, drop column if exists is_legacy;

alter table public.donations add column if not exists is_legacy boolean not null default false;
alter table public.donations add column if not exists register_no integer;

-- The imported rows, and only those. On prod on 7 Dec 2026 this matched all
-- 231 rows with source = 'legacy' (payment refs "Donor list no. 235" … "466",
-- receipt nos. LIST-0235 … LIST-0466) and nothing else.
update public.donations
set is_legacy = true,
    register_no = substring(payment_ref from '^Donor list no\. ([0-9]+)$')::int
where source = 'legacy'
  and payment_ref ~ '^Donor list no\. [0-9]+$'
  and (is_legacy is distinct from true or register_no is null);

-- One row per register number, so a repeated import cannot add a row twice.
-- (Nulls do not clash: ordinary donations have no register number.)
create unique index if not exists donations_register_no_key on public.donations (register_no);

do $$ begin
  alter table public.donations add constraint donations_register_no_legacy check (register_no is null or is_legacy);
exception when duplicate_object then null; end $$;
