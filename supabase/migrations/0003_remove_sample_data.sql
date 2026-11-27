-- Deletes every demo sample row, then resets each receipt counter to the
-- highest receipt number still issued, so real receipts start right after.
create or replace function public.remove_sample_data()
returns table (donations int, members int, committee int, bookings int)
language plpgsql security definer set search_path = public as $$
declare d int; m int; c int; b int;
begin
  delete from public.donations where is_sample; get diagnostics d = row_count;
  delete from public.members where is_sample; get diagnostics m = row_count;
  delete from public.committee where is_sample; get diagnostics c = row_count;
  delete from public.bookings where is_sample; get diagnostics b = row_count;

  update public.receipt_counters rc set last_seq = coalesce((
    select max(split_part(x.receipt_no, '/', 3)::int)
    from public.donations x
    where x.receipt_no like rc.prefix || '/' || rc.fy || '/%'
  ), 0);

  return query select d, m, c, b;
end $$;
revoke execute on function public.remove_sample_data() from public, anon, authenticated;
