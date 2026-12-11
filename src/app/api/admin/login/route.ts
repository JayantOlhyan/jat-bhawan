import { NextResponse, type NextRequest } from "next/server";
import { clientIp, loginRules, rateLimit } from "@/lib/abuse/rate-limit";
import { adminAccountEmail, isAdminClaims } from "@/lib/admin-account";
import { sessionClient } from "@/lib/admin-auth";

/**
 * Password-only sign-in: checks the password against the one admin account
 * (Supabase Auth). Failed attempts are counted per IP. An admin with a verified
 * authenticator goes on to /admin/mfa for the 6-digit code.
 */
export async function POST(request: NextRequest) {
  const back = (error: string) => {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("error", error);
    return NextResponse.redirect(url, 303);
  };
  const rules = loginRules(clientIp(request.headers));
  // Only checks: a hit is recorded for a wrong password, below.
  if (!(await rateLimit(rules, { record: false })).ok) return back("locked");

  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  if (!password) return back("1");

  let email: string;
  try {
    email = adminAccountEmail();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return back("config");
  }

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user || !isAdminClaims({ email: data.user.email, app_metadata: { role: data.user.app_metadata?.role as string | undefined } })) {
    if (data?.user) await supabase.auth.signOut();
    await rateLimit(rules);
    return back("1");
  }
  // The sign-in response comes from Supabase, so its factor list can be trusted here.
  const enrolled = (data.user.factors ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");
  return NextResponse.redirect(new URL(enrolled ? "/admin/mfa" : "/admin", request.url), 303);
}
