-- Two fixes. Safe to run twice.
--
-- 1. One UTR = one payment, whichever form it came through. 0009 already refuses
--    a membership application whose UTR was used for a donation; this adds the
--    other direction, so a membership fee can't be claimed again as a donation.
--
-- 2. A member who joined through the online form can be deleted. The application
--    is the record of the fee, so it stays (approved, member_id empty) and its
--    UTR stays used.
--
-- Rollback (only while no approved application has an empty member_id):
--   run donations_utr_guard() from 0008 and approve_application() from 0009, then
--   alter table public.membership_applications drop constraint membership_applications_member_id_fkey;
--   alter table public.membership_applications add constraint membership_applications_member_id_fkey
--     foreign key (member_id) references public.members(id);
--   alter table public.membership_applications add constraint membership_applications_check1
--     check (status <> 'approved' or member_id is not null);

create or replace function public.donations_utr_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.source = 'upi_manual' and new.status in ('pending', 'verified')
     and coalesce(trim(new.payment_ref), '') <> '' then
    perform pg_advisory_xact_lock(hashtext('utr:' || trim(new.payment_ref)));
    if exists (
      select 1 from public.donations d
      where d.id <> new.id and d.source = 'upi_manual' and d.status in ('pending', 'verified')
        and trim(d.payment_ref) = trim(new.payment_ref)
    ) or exists (
      select 1 from public.membership_applications a
      where a.payment_source = 'upi_manual' and a.status in ('pending_approval', 'approved')
        and trim(a.payment_ref) = trim(new.payment_ref)
    ) then
      raise exception 'DUPLICATE_UTR' using errcode = 'P0001',
        hint = 'This UTR is already used by another payment.';
    end if;
  end if;
  return new;
end $$;

alter table public.membership_applications drop constraint if exists membership_applications_member_id_fkey;
alter table public.membership_applications add constraint membership_applications_member_id_fkey
  foreign key (member_id) references public.members(id) on delete set null;

-- The unnamed "approved needs a member" check from 0009, found by what it checks.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.membership_applications'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%member_id IS NOT NULL%'
  loop
    execute format('alter table public.membership_applications drop constraint %I', c);
  end loop;
end $$;

-- Same as 0009, except that an approved application whose member was deleted is refused.
create or replace function public.approve_application(p_id uuid, p_actor text, p_photo text default null)
returns public.members
language plpgsql security definer set search_path = public as $$
declare a public.membership_applications; p public.membership_plans; m public.members;
begin
  select * into a from public.membership_applications where id = p_id for update;
  if not found then raise exception 'Application % not found', p_id; end if;
  if a.status = 'approved' then
    if a.member_id is null then
      raise exception 'This application was approved, but its member has since been deleted. Add the member again under Members.'
        using errcode = 'check_violation';
    end if;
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
