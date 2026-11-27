import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/server";
import { confirmPayment } from "@/lib/payments/confirm";
import { verifyCheckoutSignature } from "@/lib/payments/razorpay";

const body = z.object({
  id: z.string().uuid(),
  razorpay_payment_id: z.string().min(1).max(64),
  razorpay_order_id: z.string().min(1).max(64),
  razorpay_signature: z.string().min(1).max(256),
});

/** Razorpay Checkout's success handler posts here; the signature proves the payment. */
export async function POST(request: NextRequest) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const v = parsed.data;

  const { data: row } = await serviceClient().from("donations").select("gateway_order_id").eq("id", v.id).maybeSingle();
  if (!row || row.gateway_order_id !== v.razorpay_order_id) {
    return NextResponse.json({ error: "Order does not match this donation" }, { status: 400 });
  }
  if (!verifyCheckoutSignature(v.razorpay_order_id, v.razorpay_payment_id, v.razorpay_signature)) {
    return NextResponse.json({ error: "Payment signature is not valid" }, { status: 400 });
  }
  const d = await confirmPayment(v.id, v.razorpay_payment_id);
  return NextResponse.json({ id: d.id, receiptNo: d.receiptNo });
}
