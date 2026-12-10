-- Approval message to a new member: their member number and card, sent by
-- WhatsApp (card PDF attached) or SMS (card link) when the office approves
-- the application. Logged in `notifications` like receipts and bookings.
-- Safe to run twice.
--
-- Rollback:
--   delete from public.notifications where kind = 'member_approved';
--   drop index if exists public.notifications_member_idx;
--   alter table public.notifications drop column if exists member_id;
--   alter table public.notifications drop constraint notifications_kind_check;
--   alter table public.notifications add constraint notifications_kind_check
--     check (kind in ('receipt', 'booking_confirmed'));

alter table public.notifications
  add column if not exists member_id uuid references public.members(id) on delete cascade;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('receipt', 'booking_confirmed', 'member_approved'));

create index if not exists notifications_member_idx on public.notifications (member_id, created_at desc);
