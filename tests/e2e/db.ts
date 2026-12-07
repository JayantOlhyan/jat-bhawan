import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { E2E_REVALIDATE_SECRET } from "../../playwright.config";

/**
 * Direct database access for write tests, which run ONLY against a throwaway
 * database (E2E_ALLOW_WRITES=1): they change settings and add rows.
 *
 * Pages are pre-rendered: after changing settings, setTrust() asks the app to
 * re-render them (POST /api/revalidate, enabled for the test server only).
 */
export const WRITES = process.env.E2E_ALLOW_WRITES === "1";
export const writeSkip = "writes to the database: set E2E_ALLOW_WRITES=1 against a throwaway project";

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Write tests need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
  return (client ??= createClient(url, key, { auth: { persistSession: false } }));
}

export async function setTrust(patch: Record<string, unknown>) {
  const { error } = await db().from("trust_settings").update(patch).eq("id", 1);
  if (error) throw new Error(error.message);
  await revalidateSite();
}

/** Re-render every public page on its next visit (the test server sets REVALIDATE_SECRET). */
export async function revalidateSite() {
  const res = await fetch(`${process.env.E2E_BASE_URL ?? "http://localhost:3100"}/api/revalidate`, {
    method: "POST",
    headers: { "x-revalidate-secret": E2E_REVALIDATE_SECRET },
  });
  if (!res.ok) throw new Error(`revalidate: HTTP ${res.status}`);
}

/** A fresh 12-digit UTR, unique per call. */
export const utr = () => String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 900) + 100);

/** Empties the rate limiter, so repeated runs within 10 minutes start fresh. */
export async function clearRateLimits() {
  const { error } = await db().from("rate_limit_hits").delete().neq("key", "");
  if (error) throw new Error(error.message);
}
