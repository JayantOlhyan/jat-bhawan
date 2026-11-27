import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "@/lib/admin-auth";

/** Email + password sign-in (Supabase Auth). Only users with the admin role get in. */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const back = (error: string) => {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("error", error);
    return NextResponse.redirect(url, 303);
  };
  if (!email || !password) return back("1");

  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return back("1");
  if (data.user.app_metadata?.role !== "admin") {
    await supabase.auth.signOut();
    return back("role");
  }
  return NextResponse.redirect(new URL("/admin", request.url), 303);
}
