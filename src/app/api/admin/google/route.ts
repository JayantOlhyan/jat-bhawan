import { NextResponse, type NextRequest } from "next/server";
import { adminGoogleEmails } from "@/lib/admin-account";
import { sessionClient } from "@/lib/admin-auth";

/**
 * "Sign in with Google": sends the browser to Google through Supabase Auth.
 * Google sends it back to /api/admin/callback, which lets in only the
 * allowed addresses. The PKCE verifier is kept in a cookie by the session client.
 *
 * One tap: with a single allowed address, Google is told which account to use, so
 * someone already signed in to it on this device comes straight back. Google's
 * account list is shown only when it is needed: several allowed addresses, or
 * after another account was refused (the form sends pick=1 then).
 */
export async function POST(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const emails = adminGoogleEmails();
  const pick = emails.length > 1 || (await request.formData().catch(() => null))?.get("pick") === "1";
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/api/admin/callback`,
      skipBrowserRedirect: true,
      queryParams: { ...(emails.length === 1 ? { login_hint: emails[0] } : {}), ...(pick ? { prompt: "select_account" } : {}) },
    },
  });
  if (error || !data.url) {
    console.error("Google sign-in could not start:", error?.message ?? "no URL");
    return NextResponse.redirect(new URL("/admin/login?error=google", request.url), 303);
  }
  return NextResponse.redirect(data.url, 303);
}
