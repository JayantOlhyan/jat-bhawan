import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminAccountEmail } from "@/lib/admin-account";
import { getAdmin } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/supabase/server";

/**
 * A signed-in admin (either account) changes the password of the password
 * account. Never the Google account's own: a password on it would be a second
 * way into the trust's address that Google's 2-step verification does not guard.
 */
export async function POST(request: NextRequest) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const parsed = z.object({ password: z.string().min(10).max(72) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Use at least 10 characters." }, { status: 400 });
  let email: string;
  try {
    email = adminAccountEmail();
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "ADMIN_ACCOUNT_EMAIL is not set." }, { status: 500 });
  }
  const auth = serviceClient().auth.admin;
  const { data, error: listError } = await auth.listUsers({ perPage: 1000 });
  const user = data?.users.find((u) => u.email?.toLowerCase() === email);
  if (listError || !user) return NextResponse.json({ error: listError?.message ?? "The password account does not exist yet: run npm run admin:create." }, { status: 400 });
  const { error } = await auth.updateUserById(user.id, { password: parsed.data.password });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
