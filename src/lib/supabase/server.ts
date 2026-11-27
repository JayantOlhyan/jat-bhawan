import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertSupabaseConfigured, SUPABASE_URL } from "./config";

/**
 * Server-only client with the secret key. It bypasses RLS, so it is used only
 * by code that has already decided the caller may do the thing (public
 * projections, or an admin session checked by requireAdmin()).
 */
let client: SupabaseClient | null = null;

export function serviceClient(): SupabaseClient {
  if (client) return client;
  assertSupabaseConfigured();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set (Supabase dashboard → Project Settings → API Keys → Secret keys).");
  client = createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
