-- Rate limits for public writes (hall enquiry, donation, membership application)
-- and, later, admin sign-in. Netlify functions keep no state between requests,
-- so the counts live here. Keys are hashed by the app (no raw IPs or mobiles).
-- Safe to run twice.

create table if not exists public.rate_limit_hits (
  key text not null,
  hit_at timestamptz not null default now()
);
create index if not exists rate_limit_hits_key_idx on public.rate_limit_hits (key, hit_at desc);
alter table public.rate_limit_hits enable row level security;

-- p_rules: [{"key": "...", "limit": 5, "window_seconds": 600}, …]
-- Returns the first rule key that is already at its limit, or null when every
-- rule has room. With p_record (the default) and room in every rule, one hit is
-- recorded for each key; a refused request records nothing, so a blocked IP
-- does not also use up the mobile number's allowance. Old hits for these keys
-- are deleted on the way.
create or replace function public.rate_limit(p_rules jsonb, p_record boolean default true)
returns text
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_key text; v_limit int; v_window interval; v_count int;
begin
  for r in select * from jsonb_array_elements(p_rules) loop
    v_key := r->>'key';
    perform pg_advisory_xact_lock(hashtext('rl:' || v_key));
  end loop;

  for r in select * from jsonb_array_elements(p_rules) loop
    v_key := r->>'key';
    v_limit := (r->>'limit')::int;
    v_window := make_interval(secs => (r->>'window_seconds')::int);
    delete from public.rate_limit_hits where key = v_key and hit_at < now() - v_window;
    select count(*) into v_count from public.rate_limit_hits where key = v_key and hit_at >= now() - v_window;
    if v_count >= v_limit then return v_key; end if;
  end loop;

  -- Now and then, drop every hit older than the longest window (a day), keys not seen since included.
  if random() < 0.02 then delete from public.rate_limit_hits where hit_at < now() - interval '2 days'; end if;

  if p_record then
    insert into public.rate_limit_hits (key)
      select e->>'key' from jsonb_array_elements(p_rules) e;
  end if;
  return null;
end $$;

-- Server only (secret key), like every other function here.
revoke execute on function public.rate_limit(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.rate_limit(jsonb, boolean) to service_role;
grant all on public.rate_limit_hits to service_role;
