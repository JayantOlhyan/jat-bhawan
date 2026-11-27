import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase/config";

/**
 * Admin sign-in is Supabase Auth (email + password). A user is an admin when
 * their app_metadata.role is "admin"; only the server (secret key) can set
 * app_metadata, so a user cannot make themself an admin.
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

/** The signed-in admin, or null. Verifies the JWT (getClaims checks its signature). */
export async function getAdmin(): Promise<AdminUser | null> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  const claims = data.claims as { sub: string; email?: string; app_metadata?: { role?: string } };
  if (claims.app_metadata?.role !== "admin") return null;
  return { id: claims.sub, email: claims.email ?? "" };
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
