import { NextResponse, type NextRequest } from "next/server";
import { adminGoogleEmail } from "@/lib/admin-account";
import { sessionClient } from "@/lib/admin-auth";

/**
 * "Sign in with Google": sends the browser to Google through Supabase Auth.
 * Google sends it back to /api/admin/callback, which lets in only the one
 * allowed address. The PKCE verifier is kept in a cookie by the session client.
 */
export async function POST(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/api/admin/callback`,
      skipBrowserRedirect: true,
      // Suggest the trust's account and always show Google's account picker.
      queryParams: { login_hint: adminGoogleEmail(), prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("Google sign-in could not start:", error?.message ?? "no URL");
    return NextResponse.redirect(new URL("/admin/login?error=google", request.url), 303);
  }
  return NextResponse.redirect(data.url, 303);
}
