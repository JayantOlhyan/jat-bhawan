import "server-only";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase/config";

/**
 * Whether Google sign-in is switched on in Supabase (Authentication → Providers).
 * With it off, the button would only open an error page, so the sign-in page asks
 * first. null: could not tell (then both ways in are shown).
 */
export async function googleReady(): Promise<boolean | null> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const on = ((await res.json()) as { external?: { google?: unknown } }).external?.google;
    return typeof on === "boolean" ? on : null;
  } catch {
    return null;
  }
}
