import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { AdminRole, AdminUser } from "../data/types";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/** Service-role client. Bypasses RLS: server only, never imported by client code. */
let service: SupabaseClient | null = null;
export function serviceClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !key) throw new Error("Supabase is not configured (SUPABASE_SERVICE_ROLE_KEY missing).");
  return (service ??= createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } }));
}

/** Cookie-bound client for the signed-in admin's session. */
export async function sessionClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there; the proxy refreshes them.
        }
      },
    },
  });
}

export type AdminSession =
  | { state: "anonymous" }
  | { state: "not_admin"; email: string }
  | { state: "needs_mfa"; admin: AdminUser; enrolled: boolean }
  | { state: "ok"; admin: AdminUser };

/**
 * Who is calling. An admin only counts as signed in after 2-factor (AAL2).
 * Always verified against Supabase Auth (getUser), never just the cookie.
 */
export async function adminSession(): Promise<AdminSession> {
  const sb = await sessionClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { state: "anonymous" };
  const svc = serviceClient();
  let { data: row } = await svc.from("admins").select("user_id,email,role").eq("user_id", user.id).maybeSingle();
  if (!row) {
    // First-run bootstrap: while there are no admins at all, the login whose
    // email matches BOOTSTRAP_ADMIN_EMAIL becomes the first super admin.
    const boot = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const email = user.email?.toLowerCase();
    const { count } = await svc.from("admins").select("user_id", { count: "exact", head: true });
    if (boot && email === boot && count === 0 && user.email_confirmed_at) {
      ({ data: row } = await svc.from("admins").insert({ user_id: user.id, email, role: "super" }).select("user_id,email,role").single());
    }
  }
  if (!row) return { state: "not_admin", email: user.email ?? "" };
  const admin: AdminUser = { userId: row.user_id, email: row.email, role: row.role as AdminRole };
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") return { state: "needs_mfa", admin, enrolled: aal?.nextLevel === "aal2" };
  return { state: "ok", admin };
}

export async function currentAdmin(): Promise<AdminUser | null> {
  const s = await adminSession();
  return s.state === "ok" ? s.admin : null;
}
