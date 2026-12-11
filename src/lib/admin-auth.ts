import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { isAdminClaims } from "./admin-account";
import { serviceClient } from "./supabase/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase/config";

/**
 * Admin sign-in is Supabase Auth, by password (/api/admin/login) or by Google
 * (/api/admin/google → /api/admin/callback). A user is an admin when their
 * app_metadata.role is "admin" and their address is one of the two admin
 * accounts (isAdminClaims); only the server (secret key) can set app_metadata,
 * so a user cannot make themself an admin.
 *
 * 2-step sign-in (TOTP): once the admin has a verified authenticator factor,
 * every admin page and API call needs an aal2 session (password + code).
 * Whether a factor exists is asked of Supabase with the secret key, never read
 * from the session cookie (its user object is not signed).
 */

export interface AdminUser {
  id: string;
  email: string;
}

export async function sessionClient() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

export type AdminSession =
  | { state: "anonymous" }
  | { state: "needs_mfa"; admin: AdminUser }
  | { state: "ok"; admin: AdminUser; mfa: boolean };

/** True when the user has a verified TOTP factor. Errors count as "yes" (fail closed). */
export async function hasVerifiedFactor(userId: string): Promise<boolean> {
  try {
    const { data, error } = await serviceClient().auth.admin.mfa.listFactors({ userId });
    if (error) throw error;
    return (data?.factors ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");
  } catch (e) {
    console.error("listFactors failed, requiring 2-step sign-in:", e instanceof Error ? e.message : e);
    return true;
  }
}

/** Who is signed in, and whether they still owe the 2-step code. Once per request. */
export const getAdminSession = cache(async (): Promise<AdminSession> => {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return { state: "anonymous" };
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return { state: "anonymous" };
  const claims = data.claims as { sub: string; email?: string; aal?: string; app_metadata?: { role?: string } };
  if (!isAdminClaims(claims)) return { state: "anonymous" };
  const admin = { id: claims.sub, email: claims.email ?? "" };
  // aal comes from the verified JWT: aal2 means the code was given this session.
  if (claims.aal === "aal2") return { state: "ok", admin, mfa: true };
  if (await hasVerifiedFactor(claims.sub)) return { state: "needs_mfa", admin };
  return { state: "ok", admin, mfa: false };
});

/** The signed-in admin with every step done, or null. */
export async function getAdmin(): Promise<AdminUser | null> {
  const s = await getAdminSession();
  return s.state === "ok" ? s.admin : null;
}

export class NotAdminError extends Error {
  constructor() {
    super("Admin sign-in required");
    this.name = "NotAdminError";
  }
}

export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) throw new NotAdminError();
  return admin;
}
