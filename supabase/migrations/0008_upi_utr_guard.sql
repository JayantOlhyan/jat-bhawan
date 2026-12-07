-- One UTR = one live donation. A UPI reference already used by a pending or
-- verified manual-UPI donation is refused (typo, double submit, or a copied
-- reference). Voided or failed entries free their UTR for a corrected one.
-- A trigger, not a unique index, so any old duplicates don't block this migration.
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
    ) then
      raise exception 'DUPLICATE_UTR' using errcode = 'P0001',
        hint = 'This UTR is already used by another donation.';
    end if;
  end if;
  return new;
end $$;
create trigger donations_utr_guard before insert or update of source, status, payment_ref on public.donations
  for each row execute function public.donations_utr_guard();
