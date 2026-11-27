import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  const supabase = await sessionClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/admin/login", request.url), 303);
}
