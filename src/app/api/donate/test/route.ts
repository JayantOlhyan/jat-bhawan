import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { confirmPayment } from "@/lib/payments/confirm";
import { testPaymentsAllowed } from "@/lib/payments/razorpay";

const body = z.object({ id: z.string().uuid(), outcome: z.enum(["success", "failure"]) });

/** The built-in test payment (no gateway configured, development only). */
export async function POST(request: NextRequest) {
  if (!testPaymentsAllowed()) return NextResponse.json({ error: "Test payments are off" }, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { id, outcome } = parsed.data;
  const repos = createSupabaseRepos();
  const d = await repos.donations.get(id);
  if (!d || d.source !== "online") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (d.status !== "created" && d.status !== "failed") return NextResponse.json({ error: `This donation is already ${d.status}` }, { status: 409 });
  if (outcome === "failure") {
    await repos.donations.markFailed(id);
    return NextResponse.json({ id, status: "failed" });
  }
  const v = await confirmPayment(id, `TESTPAY${Date.now().toString(36).toUpperCase()}`);
  return NextResponse.json({ id, receiptNo: v.receiptNo });
}
