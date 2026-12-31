import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { SITE_TAG } from "./data/cache";
import { createSupabaseRepos } from "./data/supabase/repos";

type Messages = { [key: string]: string | Messages };

/**
 * Every page's translations wait on these, so they come from the data cache
 * (tag "site", cleared by every admin change that re-renders the site, text
 * edits included) instead of a database round trip per request.
 */
const overridesCached = unstable_cache(
  (locale: "hi" | "en") => createSupabaseRepos().content.overrides(locale),
  ["content-overrides-v1"],
  { tags: [SITE_TAG], revalidate: 3600 },
);

/** Admin overrides for one locale, once per request. A database outage falls back to the built-in text (and is not cached). */
export const loadOverrides = cache(async (locale: "hi" | "en"): Promise<Record<string, string>> => {
  try {
    return await overridesCached(locale);
  } catch (e) {
    // Build or run time alike: the built-in text is always a correct page.
    console.warn(`⚠ content overrides (${locale}) unavailable, using the built-in text:`, e instanceof Error ? e.message : e);
    return {};
  }
});

/**
 * Returns a copy of `base` with each dotted key replaced. A key may also be new
 * inside an existing group (a caption for an uploaded photo: Gallery.photos.<id>).
 */
export function applyOverrides<T extends object>(base: T, overrides: Record<string, string>): T {
  if (!Object.keys(overrides).length) return base;
  const out = structuredClone(base) as unknown as Messages;
  for (const [key, value] of Object.entries(overrides)) {
    const parts = key.split(".");
    let node: Messages | string | undefined = out;
    for (const p of parts.slice(0, -1)) node = typeof node === "object" ? node[p] : undefined;
    const last = parts[parts.length - 1];
    if (node && typeof node === "object" && (node[last] === undefined || typeof node[last] === "string")) node[last] = value;
  }
  return out as unknown as T;
}

/** Every string in a messages file as [dotted.key, value], in file order. List items have their number as the last part of the key (Home.facts.0.value). */
export function flatten(obj: object, prefix = ""): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]): [string, string][] =>
    typeof v === "string" ? [[prefix + k, v]] : v && typeof v === "object" ? flatten(v, `${prefix}${k}.`) : [],
  );
}
