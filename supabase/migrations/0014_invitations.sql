-- Digital invitations (ported from the old backend/supabase line, K3).
-- The office writes each invitation in Hindi and English in Admin → Invitations;
-- the page /[locale]/invite/<slug> shows it only once it is published.
-- Server-only like every other table: RLS on, no policies, service_role grants.
-- Safe to run twice.
--
-- Rollback (revert the code first):
--   drop trigger if exists invitations_changed on public.invitations;
--   drop table if exists public.invitations;

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title_hi text not null,
  title_en text not null,
  body_hi text not null default '',
  body_en text not null default '',
  event_at timestamptz not null,
  venue_hi text not null default '',
  venue_en text not null default '',
  map_url text,
  cover_src text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invitations_slug_key unique (slug),
  constraint invitations_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  constraint invitations_title_len check (char_length(title_hi) between 1 and 150 and char_length(title_en) between 1 and 150),
  constraint invitations_body_len check (char_length(body_hi) <= 4000 and char_length(body_en) <= 4000),
  constraint invitations_venue_len check (char_length(venue_hi) <= 200 and char_length(venue_en) <= 200),
  constraint invitations_map_url check (map_url is null or (map_url ~ '^https://' and char_length(map_url) <= 500)),
  constraint invitations_cover_src check (cover_src is null or (cover_src ~ '^https?://' and char_length(cover_src) <= 500))
);

alter table public.invitations enable row level security;
revoke all on public.invitations from anon, authenticated;
grant all on public.invitations to service_role;

-- Open admin pages refresh on the "content" topic, like photos and page text.
drop trigger if exists invitations_changed on public.invitations;
create trigger invitations_changed after insert or update or delete on public.invitations
  for each statement execute function public.broadcast_change('content');
