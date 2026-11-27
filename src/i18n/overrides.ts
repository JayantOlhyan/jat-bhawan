import "server-only";
import { unstable_cache } from "next/cache";
import { isLive } from "../lib/supabase/env";
import { serviceClient } from "../lib/supabase/server";

/**
 * Admin text overrides (table page_content, key = message path such as
 * "Hall.lead"). Merged over messages/{hi,en}.json, so the office can change
 * any wording on the site without a code change. Cached; the gateway clears
 * the "content" tag when an override is saved.
 */
export const loadOverrides = unstable_cache(
  async (): Promise<{ key: string; body_hi: string; body_en: string }[]> => {
    if (!isLive) return [];
    const { data, error } = await serviceClient().from("page_content").select("key, body_hi, body_en");
    if (error) {
      console.error("[content] overrides unavailable", error.message);
      return [];
    }
    return data ?? [];
  },
  ["page-content"],
  { tags: ["content"], revalidate: 300 },
);

type Messages = Record<string, unknown>;

/** Sets a dotted path on a deep copy. Only overrides existing string leaves (no new keys, no structure changes). */
export function applyOverrides(base: Messages, rows: { key: string; body_hi: string; body_en: string }[], locale: string): Messages {
  if (!rows.length) return base;
  const out = structuredClone(base);
  for (const r of rows) {
    const text = locale === "hi" ? r.body_hi : r.body_en;
    if (!text?.trim()) continue;
    const parts = r.key.split(".");
    let node: unknown = out;
    for (const p of parts.slice(0, -1)) node = node && typeof node === "object" ? (node as Messages)[p] : undefined;
    const leaf = parts.at(-1)!;
    if (node && typeof node === "object" && typeof (node as Messages)[leaf] === "string") (node as Messages)[leaf] = text;
  }
  return out;
}
