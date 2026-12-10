import { NextResponse, type NextRequest } from "next/server";
import { getAdmin } from "@/lib/admin-auth";
import { sendMemberApproved } from "@/lib/notify";

export const maxDuration = 30;

/** Admin: send (or resend) a member's number and card to their mobile now, and report what happened. */
export async function POST(_request: NextRequest, ctx: RouteContext<"/api/admin/members/[id]/send-card">) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const { id } = await ctx.params;
  return NextResponse.json(await sendMemberApproved(id));
}
