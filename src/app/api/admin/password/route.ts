import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAdmin, sessionClient } from "@/lib/admin-auth";

/** The signed-in admin changes their own password. */
export async function POST(request: NextRequest) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const parsed = z.object({ password: z.string().min(10).max(72) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Use at least 10 characters." }, { status: 400 });
  const { error } = await (await sessionClient()).auth.updateUser({ password: parsed.data.password });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
