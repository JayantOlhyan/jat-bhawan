import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { confirmPayment } from "@/lib/payments/confirm";
import { verifyWebhookSignature } from "@/lib/payments/razorpay";
import { serviceClient } from "@/lib/supabase/server";

/**
 * Razorpay webhook (Dashboard → Webhooks → URL /api/razorpay/webhook, events
 * payment.captured, order.paid, payment.failed). It catches payments whose
 * browser closed before the checkout handler ran.
 */
interface WebhookEvent {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string; status: string } };
    order?: { entity: { id: string } };
  };
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-razorpay-signature") ?? "")) {
    return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  }
  const evt = JSON.parse(raw) as WebhookEvent;
  const payment = evt.payload.payment?.entity;
  const orderId = payment?.order_id ?? evt.payload.order?.entity.id;
  if (!orderId) return NextResponse.json({ ok: true });

  const { data: row } = await serviceClient().from("donations").select("id, status").eq("gateway_order_id", orderId).maybeSingle();
  if (!row) return NextResponse.json({ ok: true }); // not ours (or a hall payment later)

  try {
    if ((evt.event === "payment.captured" || evt.event === "order.paid") && payment) {
      await confirmPayment(row.id, payment.id);
    } else if (evt.event === "payment.failed" && row.status === "created") {
      await createSupabaseRepos().donations.markFailed(row.id);
    }
  } catch (e) {
    console.error("razorpay webhook:", e);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 }); // Razorpay retries
  }
  return NextResponse.json({ ok: true });
}
