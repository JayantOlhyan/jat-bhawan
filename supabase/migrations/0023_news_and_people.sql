-- Everything on the public site becomes editable in the admin:
--   * the committee moves from code (src/lib/committee.ts) into its table, with
--     switches for: on the site at all, name, photo, phone, home page, contact person;
--   * members get the same name and photo switches;
--   * news and articles: a new table, a public /news page and one page per post;
--   * the Google Maps link moves into the trust's settings.
--
-- Safe to run twice: the committee is filled only while it has no real rows.
-- Apply before deploying the code that uses it.
--
-- Rollback (revert the code first):
--   drop table if exists public.news;
--   alter table public.committee drop column if exists visible, drop column if exists show_name, drop column if exists show_photo,
--     drop column if exists on_home, drop column if exists is_contact;
--   alter table public.members drop column if exists show_name, drop column if exists show_photo;
--   alter table public.trust_settings drop column if exists map_url;

-- ── People ────────────────────────────────────────────────────────────────
alter table public.committee
  add column if not exists visible boolean not null default true,
  add column if not exists show_name boolean not null default true,
  add column if not exists show_photo boolean not null default true,
  -- Shown on the home page.
  add column if not exists on_home boolean not null default false,
  -- Listed under "Phone" on the contact page, the home page and the footer. The
  -- first one (by post_rank) also takes donations too large to give online.
  add column if not exists is_contact boolean not null default false;

alter table public.members
  add column if not exists show_name boolean not null default true,
  add column if not exists show_photo boolean not null default true;

-- The core committee as printed on the board at the Bhawan. The General
-- Secretary's number is left out on request.
insert into public.committee (id, post_rank, post_hi, post_en, name, name_hi, phone, phone_public, photo, on_home, is_contact)
select v.id::uuid, v.rank, v.post_hi, v.post_en, v.name, v.name_hi, v.phone, v.phone is not null,
       '/committee/core-' || v.rank || '.webp', v.rank in (1, 4, 6), v.rank in (6, 9)
  from (values
    ('00000000-0000-4000-8000-000000000001', 1, 'अध्यक्ष', 'President', 'Ranbir Singh Gahlot', 'रणबीर सिंह गहलोत', '9717871267'),
    ('00000000-0000-4000-8000-000000000002', 2, 'वरिष्ठ उपाध्यक्ष', 'Sr. Vice President', 'Om Parkash Sehrawat', 'ओम प्रकाश सहरावत', '9212402230'),
    ('00000000-0000-4000-8000-000000000003', 3, 'उपाध्यक्ष', 'Vice President', 'Sewa Singh Dalal', 'सेवा सिंह दलाल', '9654880908'),
    ('00000000-0000-4000-8000-000000000004', 4, 'महासचिव', 'General Secretary', 'Jagbir Singh (Jaggu)', 'जगवीर सिंह (जग्गू)', null),
    ('00000000-0000-4000-8000-000000000005', 5, 'सचिव', 'Secretary', 'Jagbir Gahlot', 'जगवीर गहलोत', '9868816792'),
    ('00000000-0000-4000-8000-000000000006', 6, 'कोषाध्यक्ष', 'Treasurer', 'Pankaj Shokeen', 'पंकज शौकीन', '9990029999'),
    ('00000000-0000-4000-8000-000000000007', 7, 'उपकोषाध्यक्ष', 'Vice Treasurer', 'Dilbag Drall', 'दिलबाग दराल', '9717314440'),
    ('00000000-0000-4000-8000-000000000008', 8, 'ऑडिटर', 'Auditor', 'Bijender Chhikara', 'बिजेंदर छिकारा', '9711234040'),
    ('00000000-0000-4000-8000-000000000009', 9, 'मीडिया प्रभारी', 'Media In-Charge', 'Vijay Dhankhar', 'विजय धनखड़', '9212645657')
  ) as v (id, rank, post_hi, post_en, name, name_hi, phone)
 where not exists (select 1 from public.committee c where not c.is_sample);

-- Demo rows were never on the page (the list was in code): keep them off it.
update public.committee set visible = false where is_sample and visible;

-- ── News and articles ─────────────────────────────────────────────────────
create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  kind text not null default 'news',
  -- One language is enough; the page falls back to the other.
  title_hi text not null default '',
  title_en text not null default '',
  body_hi text not null default '',
  body_en text not null default '',
  author text not null default '',
  show_author boolean not null default true,
  cover_src text,
  -- More photos, shown under the text.
  images text[] not null default '{}',
  news_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint news_slug_key unique (slug),
  constraint news_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  constraint news_kind check (kind in ('news', 'article')),
  constraint news_title check (char_length(title_hi) <= 200 and char_length(title_en) <= 200 and title_hi || title_en <> ''),
  constraint news_body_len check (char_length(body_hi) <= 20000 and char_length(body_en) <= 20000),
  constraint news_author_len check (char_length(author) <= 80),
  constraint news_images_max check (cardinality(images) <= 20)
);
create index if not exists news_public_idx on public.news (news_date desc, created_at desc) where is_published;

alter table public.news enable row level security;
revoke all on public.news from anon, authenticated;
grant all on public.news to service_role;

drop trigger if exists news_changed on public.news;
create trigger news_changed after insert or update or delete on public.news
  for each statement execute function public.broadcast_change('content');

-- ── Trust settings ────────────────────────────────────────────────────────
-- Empty: the site opens a Google Maps search for the Bhawan.
alter table public.trust_settings add column if not exists map_url text not null default ''
  constraint trust_settings_map_url check (map_url = '' or (map_url ~ '^https://' and char_length(map_url) <= 500));
