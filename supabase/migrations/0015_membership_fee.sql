-- Real membership fee, from the printed membership receipt book
-- (सदस्यता रसीद, जाट समाज नजफगढ़, Regd. S/284/95): ₹21,000, one-time.
-- The life plan carries it and is shown on the public page; the sample
-- general plan stays hidden (the receipt has no yearly fee).
-- Safe to run twice.
--
-- Rollback:
--   update public.membership_plans set fee_paise = 1100000, active = false, sort_order = 2 where id = 'plan-life';

insert into public.membership_plans (id, member_type, name_hi, name_en, fee_paise, validity_months, active, sort_order)
values ('plan-life', 'life', 'आजीवन सदस्यता', 'Life membership', 2100000, null, true, 0)
on conflict (id) do update set
  member_type = excluded.member_type,
  name_hi = excluded.name_hi,
  name_en = excluded.name_en,
  fee_paise = excluded.fee_paise,
  validity_months = excluded.validity_months,
  active = excluded.active,
  sort_order = excluded.sort_order;

update public.membership_plans set active = false where id = 'plan-general';
