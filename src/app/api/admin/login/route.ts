import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_ACCOUNT_EMAIL } from "@/lib/admin-account";
import { sessionClient } from "@/lib/admin-auth";

/** Password-only sign-in: checks the password against the one admin account (Supabase Auth). */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const back = () => {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("error", "1");
    return NextResponse.redirect(url, 303);
  };
  if (!password) return back();

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: ADMIN_ACCOUNT_EMAIL, password });
  if (error || !data.user) return back();
  if (data.user.app_metadata?.role !== "admin") {
    await supabase.auth.signOut();
    return back();
  }
  return NextResponse.redirect(new URL("/admin", request.url), 303);
}
