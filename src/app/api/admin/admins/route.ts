import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAdmin } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/supabase/server";

/** Admin accounts: Supabase Auth users whose app_metadata.role is "admin". */

export async function GET() {
  if (!(await getAdmin())) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const { data, error } = await serviceClient().auth.admin.listUsers({ perPage: 1000 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const admins = data.users
    .filter((u) => u.app_metadata?.role === "admin")
    .map((u) => ({ id: u.id, email: u.email ?? "", lastSignIn: u.last_sign_in_at ?? null, createdAt: u.created_at }));
  return NextResponse.json({ admins });
}

const addBody = z.object({ email: z.string().email(), password: z.string().min(10).max(72) });

/** Adds an admin with a starting password (they change it after signing in), or promotes an existing user. */
export async function POST(request: NextRequest) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const parsed = addBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter an email and a password of at least 10 characters." }, { status: 400 });
  const { email, password } = parsed.data;
  const auth = serviceClient().auth.admin;
  const { error } = await auth.createUser({ email, password, email_confirm: true, app_metadata: { role: "admin" } });
  if (error) {
    // Already a user: promote them instead.
    const { data } = await auth.listUsers({ perPage: 1000 });
    const existing = data?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (!existing) return NextResponse.json({ error: error.message }, { status: 400 });
    const { error: e2 } = await auth.updateUserById(existing.id, { app_metadata: { role: "admin" } });
    if (e2) return NextResponse.json({ error: e2.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

/** Removes admin rights (the account stays, it just cannot open /admin). Not yourself. */
export async function DELETE(request: NextRequest) {
  const me = await getAdmin();
  if (!me) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (id === me.id) return NextResponse.json({ error: "You cannot remove your own admin rights." }, { status: 400 });
  const { error } = await serviceClient().auth.admin.updateUserById(id, { app_metadata: { role: null } });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

