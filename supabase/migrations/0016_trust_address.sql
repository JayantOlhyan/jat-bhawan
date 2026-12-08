-- Real address and registration number, from the printed membership receipt
-- (जाट समाज नजफगढ़, रजि. नं. S/284/95). The phone number on that receipt is
-- deliberately NOT used here.
--
-- Rollback:
--   update public.trust_settings set
--     reg_no = 'REG/XXXX/XXXX (placeholder)',
--     address_hi = '[पता: प्लेसहोल्डर], नजफगढ़, नई दिल्ली 110043',
--     address_en = '[Address: placeholder], Najafgarh, New Delhi 110043'
--   where id = 1;

update public.trust_settings set
  reg_no = 'S/284/95',
  address_hi = 'जाट भवन, झाड़ौदा रोड, निकट अनाज मण्डी, नजफगढ़, नई दिल्ली - 110043',
  address_en = 'Jat Bhawan, Jharoda Road, near Anaj Mandi, Najafgarh, New Delhi - 110043'
where id = 1;
