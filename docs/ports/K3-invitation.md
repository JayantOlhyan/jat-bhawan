# Port plan K3: invitation page

Source: `origin/backend/supabase`: `invitations` table, `/[locale]/invite/[slug]`, Admin → Invitations.

## Scope of this PR (implemented)
- **Migration `0014_invitations.sql`:**
  - `invitations` (slug, `title_hi/en`, `body_hi/en`, `event_at`, `venue_hi/en`, `map_url`, `cover_src`, `is_published`, `updated_at`), with RLS on and server-only grants (main's pattern: the browser never reads tables);
  - the slug is checked as `^[a-z0-9-]{3,60}$`.
- **Repos:** `invitations.getPublic(slug)` (published only), `list()`, `save()` and `remove()` (admin). The admin methods are in `rpc.ts`; saves revalidate the site.
- **`/[locale]/invite/[slug]`** (ported layout):
  - title, brass rule, body, a when/where card, a map link, and "Share on WhatsApp";
  - `noindex`; 404 for an unknown or unpublished slug;
  - the date is formatted in IST in the page's language.
- **Admin → Invitations:** create, edit, publish/unpublish and delete; copy the link; optional cover photo upload.
- **No wording is invented.** The office types the title, text and venue in both languages. Nothing is public until **Published** is ticked.

## Differences from the old line
- The cover photo is uploaded in the invitation form (Storage folder `invitations`, the same upload route as Photos), not the old `media` table.
- There is no audit log or roles (main has one admin).
- The share text is just the title and the link. The old line added the phrase "You are invited:"; that would be invented invitation wording, so it is left out.
