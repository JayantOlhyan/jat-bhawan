-- A gateway can capture a payment after the donor closed the checkout (which
-- marked the attempt failed). Proof of payment wins: failed → verified is allowed.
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
  if d.status not in ('created', 'pending', 'failed') then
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
revoke execute on function public.verify_donation(uuid, text) from public, anon, authenticated;
