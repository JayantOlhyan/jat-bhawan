-- Sample rows loaded for the client demo. Admin → Dashboard → "Remove sample
-- data" deletes every row flagged here, before launch.
alter table public.donations add column is_sample boolean not null default false;
alter table public.members add column is_sample boolean not null default false;
alter table public.committee add column is_sample boolean not null default false;
alter table public.bookings add column is_sample boolean not null default false;
