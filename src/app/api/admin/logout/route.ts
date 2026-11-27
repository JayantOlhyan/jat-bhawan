import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin-auth";
import { isLive } from "@/lib/supabase/env";
import { sessionClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (isLive) await (await sessionClient()).auth.signOut();
  const res = NextResponse.redirect(new URL("/admin/login", request.url), 303);
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
