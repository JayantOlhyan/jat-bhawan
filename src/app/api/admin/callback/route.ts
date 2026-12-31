import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { adminGoogleEmails } from "@/lib/admin-account";
import { sessionClient } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/supabase/server";

/** True when Google itself vouched for an allowed address on this account. */
function isAllowedGoogleUser(user: User): boolean {
  const allowed = user.email?.toLowerCase();
  if (!allowed || !adminGoogleEmails().includes(allowed)) return false;
  return (user.identities ?? []).some(
    (i) => i.provider === "google" && String(i.identity_data?.email ?? "").toLowerCase() === allowed && i.identity_data?.email_verified !== false,
  );
}

/**
 * Google sends the browser back here with a one-time code. The code becomes a
 * session; then only an allowed Google address is kept signed in. On its first
 * sign-in it is marked app_metadata.role = "admin" (secret key) and the session
 * is refreshed so the cookie carries the role. Any other Google account is signed
 * out and its stray Supabase user deleted (this site has no other sign-ins).
 */
export async function GET(request: NextRequest) {
  const back = (error: string) => NextResponse.redirect(new URL(`/admin/login?error=${error}`, request.url), 303);
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (!code) return back(params.get("error") === "access_denied" ? "cancelled" : "google");

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("Google sign-in failed:", error?.message ?? "no user");
    return back("google");
  }
  const user = data.user;

  if (!isAllowedGoogleUser(user)) {
    await supabase.auth.signOut();
    if (user.app_metadata?.role !== "admin") {
      const { error: delError } = await serviceClient().auth.admin.deleteUser(user.id);
      if (delError) console.error("Could not delete a refused Google sign-in:", delError.message);
    }
    return back("not_allowed");
  }

  if (user.app_metadata?.role !== "admin") {
    const { error: roleError } = await serviceClient().auth.admin.updateUserById(user.id, { app_metadata: { role: "admin" } });
    const { error: refreshError } = roleError ? { error: roleError } : await supabase.auth.refreshSession();
    if (roleError || refreshError) {
      console.error("Could not mark the admin account:", (roleError ?? refreshError)?.message);
      await supabase.auth.signOut();
      return back("google");
    }
  }
  return NextResponse.redirect(new URL("/admin", request.url), 303);
}
