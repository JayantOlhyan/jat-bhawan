-- Hall bookings store the event type as a key (wedding, engagement, bhaat,
-- birthday, meeting, other) instead of the label shown on the page, which was
-- Hindi or English depending on the visitor's language. This maps existing
-- labels in either language to their key. Any other text (an old free-text
-- entry from the admin) is left as it is; the admin shows it unchanged.
-- Safe to run twice. On prod on 7 Dec 2026 there were no bookings.
--
-- Rollback: not needed for the app (it shows keys and old labels alike). To put
-- English labels back: update public.bookings set event_type = case event_type
--   when 'wedding' then 'Wedding' when 'engagement' then 'Engagement' when 'bhaat' then 'Bhaat ceremony'
--   when 'birthday' then 'Birthday' when 'meeting' then 'Community meeting' when 'other' then 'Other' else event_type end;

update public.bookings
set event_type = case
  when lower(btrim(event_type)) in ('wedding', 'विवाह') then 'wedding'
  when lower(btrim(event_type)) in ('engagement', 'सगाई') then 'engagement'
  when lower(btrim(event_type)) in ('bhaat', 'bhaat ceremony', 'भात') then 'bhaat'
  when lower(btrim(event_type)) in ('birthday', 'जन्मदिन') then 'birthday'
  when lower(btrim(event_type)) in ('meeting', 'community meeting', 'सामाजिक बैठक') then 'meeting'
  when lower(btrim(event_type)) in ('other', 'अन्य') then 'other'
  else event_type
end
where lower(btrim(event_type)) in (
  'wedding', 'विवाह', 'engagement', 'सगाई', 'bhaat', 'bhaat ceremony', 'भात', 'birthday', 'जन्मदिन',
  'meeting', 'community meeting', 'सामाजिक बैठक', 'other', 'अन्य'
) and event_type not in ('wedding', 'engagement', 'bhaat', 'birthday', 'meeting', 'other');
