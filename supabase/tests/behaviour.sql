-- Run against a fresh DB after migrations. Every assert raises on failure.
\set ON_ERROR_STOP 1
begin;
insert into funds(slug,name_hi,name_en) values ('bhawan','भवन निर्माण','Building') ;
-- receipts: gap-free, idempotent
insert into payments(id,purpose,amount_paise,source,payer_name,payer_mobile) values ('00000000-0000-0000-0000-0000000000a1','donation',110000,'online','A','9');
insert into donations(id,payment_id,fund_id,amount_paise,donor_name,source,donated_at)
  select '00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1',id,110000,'Ram','online','2026-12-08' from funds where slug='bhawan';
insert into donations(id,fund_id,amount_paise,donor_name,source,display,donated_at)
  select '00000000-0000-0000-0000-0000000000d2',id,500000,'Shyam','cash','anonymous','2026-12-08' from funds where slug='bhawan';
do $$ declare r1 text; r2 text; r3 text; begin
  r1 := (verify_donation('00000000-0000-0000-0000-0000000000d1','pay_X')).receipt_no;
  r2 := (verify_donation('00000000-0000-0000-0000-0000000000d1','pay_X')).receipt_no;
  r3 := (verify_donation('00000000-0000-0000-0000-0000000000d2')).receipt_no;
  assert r1 = 'JBN/2026-27/0001', 'receipt1 '||r1;
  assert r1 = r2, 'not idempotent';
  assert r3 = 'JBN/2026-27/0002', 'receipt2 '||r3;
  assert (select status from payments where id='00000000-0000-0000-0000-0000000000a1')='verified';
  assert (select count(*) from ticker_events)=2, 'ticker';
  assert (select donor_name from public_donations where id='00000000-0000-0000-0000-0000000000d2') is null, 'anon leak';
  assert fy_of('2027-03-31 20:00+05:30')='2026-27' and fy_of('2027-04-01 00:30+05:30')='2027-28', 'fy';
end $$;
-- void needs reason
do $$ begin
  begin update donations set status='void' where id='00000000-0000-0000-0000-0000000000d2'; assert false,'void w/o reason allowed';
  exception when check_violation then null; end;
end $$;
-- halls: full vs morning clash
insert into resources(id,kind,slug,name_hi,name_en,units) values ('00000000-0000-0000-0000-0000000000f1','hall','main','मुख्य हॉल','Main hall',1),
  ('00000000-0000-0000-0000-0000000000f2','room','ac','एसी कमरा','AC room',2);
insert into bookings(resource_id,date_from,date_to,slot,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f1','2026-12-20','2026-12-20','morning','confirmed','X','1');
insert into bookings(resource_id,date_from,date_to,slot,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f1','2026-12-20','2026-12-20','evening','confirmed','Y','1');
do $$ begin
  begin insert into bookings(resource_id,date_from,date_to,slot,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f1','2026-12-20','2026-12-20','full','tentative','Z','1');
    assert false,'full over morning allowed';
  exception when raise_exception then null; end;
  -- enquiry never blocks
  insert into bookings(resource_id,date_from,date_to,slot,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f1','2026-12-20','2026-12-20','full','enquiry','E','1');
end $$;
-- rooms: 2 units, multi-night overlap
insert into bookings(resource_id,date_from,date_to,slot,units,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f2','2026-12-10','2026-12-12','night',1,'confirmed','R1','1');
insert into bookings(resource_id,date_from,date_to,slot,units,status,hold_expires_at,name,mobile) values ('00000000-0000-0000-0000-0000000000f2','2026-12-12','2026-12-13','night',1,'hold',now()+interval '15 min','R2','1');
do $$ begin
  begin insert into bookings(resource_id,date_from,date_to,slot,units,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f2','2026-12-11','2026-12-12','night',1,'confirmed','R3','1');
    assert false,'room overbooked';
  exception when raise_exception then null; end;
  -- expired hold frees capacity
  update bookings set hold_expires_at = now() - interval '1 min' where name='R2';
  assert expire_holds() = 1, 'expire';
  insert into bookings(resource_id,date_from,date_to,slot,units,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f2','2026-12-11','2026-12-12','night',1,'confirmed','R3','1');
end $$;
-- membership approval
insert into membership_plans(id,member_type,name_hi,name_en,fee_paise,validity_months) values ('00000000-0000-0000-0000-0000000000b1','life','आजीवन','Life',1100000,null);
insert into membership_applications(id,plan_id,status,name,father_name,village,phone,consent_display) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','pending_approval','Hari','Mohan','Najafgarh','98',true);
do $$ declare m members; m2 members; begin
  m := approve_application('00000000-0000-0000-0000-0000000000c1','admin@x');
  m2 := approve_application('00000000-0000-0000-0000-0000000000c1','admin@x');
  assert m.member_no='JBN-M-0001' and m.id=m2.id, 'approve';
  assert (select count(*) from public_members)=1;
end $$;
commit;
-- anon: no personal tables, views ok
set role anon;
do $$ begin
  begin perform * from donations; assert false; exception when insufficient_privilege then null; end;
end $$;
select count(*) as anon_sees_public_donations from public_donations;
do $$ begin assert (select count(*) from donations) = 0, 'anon sees donations via RLS'; exception when insufficient_privilege then null; end $$;
do $$ begin begin perform verify_donation(gen_random_uuid()); assert false,'anon can verify'; exception when insufficient_privilege then null; end; end $$;
reset role;
select count(*) as audit_rows from audit_log;
\echo ALL_BEHAVIOUR_TESTS_PASSED

-- ───── migration 2 ─────
begin;
do $$ declare b1 text; b2 text; a membership_applications; begin
  insert into resources(id,kind,slug,name_hi,name_en,units) values ('00000000-0000-0000-0000-0000000000f9','hall','second','दूसरा','Second',1);
  insert into bookings(resource_id,date_from,date_to,slot,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f9','2027-01-05','2027-01-05','full','enquiry','N1','1') returning booking_no into b1;
  insert into bookings(resource_id,date_from,date_to,slot,status,name,mobile) values ('00000000-0000-0000-0000-0000000000f9','2027-01-06','2027-01-06','full','enquiry','N2','1') returning booking_no into b2;
  assert b1 ~ '^JBN-B-\d{4}-\d{4}$' and b2 > b1, 'booking numbers '||b1||' '||b2;
  insert into membership_applications(id,plan_id,status,name,father_name,village,phone) values ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000b1','pending_approval','Jai','Ram','Dwarka','97');
  begin perform reject_application('00000000-0000-0000-0000-0000000000c2','x',' '); assert false,'empty reason'; exception when raise_exception then null; end;
  a := reject_application('00000000-0000-0000-0000-0000000000c2','admin@x','Not eligible');
  assert a.status='rejected';
  begin perform approve_application('00000000-0000-0000-0000-0000000000c2','x'); assert false,'approved a rejected app'; exception when raise_exception then null; end;
  insert into members(name, member_type) values ('Manual','general');
  assert (select card_code from members where name='Manual') ~ '^[0-9a-f]{12}$', 'card code';
  assert next_member_no() = 'JBN-M-0002', 'manual member no';
  assert (select count(*) from funds) >= 3 and (select count(*) from tiers) >= 5, 'seed';
end $$;
commit;
\echo MIGRATION2_TESTS_PASSED
