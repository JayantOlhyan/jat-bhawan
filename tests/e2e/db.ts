import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Direct database access for write tests, which run ONLY against a throwaway
 * database (E2E_ALLOW_WRITES=1): they change settings and add rows.
 *
 * Some pages are pre-rendered, so prepare the database BEFORE `next build`:
 *   update membership_plans set active = true where id = 'plan-general';
 *   update trust_settings set upi_manual = true, upi_id = 'jatbhawan.test@upi' where id = 1;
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
}

/** A fresh 12-digit UTR, unique per call. */
export const utr = () => String(Date.now()).slice(-9) + String(Math.floor(Math.random() * 900) + 100);
