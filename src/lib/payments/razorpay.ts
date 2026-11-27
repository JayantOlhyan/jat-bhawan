import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay Orders + Checkout. The browser never decides a payment succeeded:
 * the server checks Razorpay's signature (checkout handler) or the webhook
 * signature before a donation is marked verified and a receipt is issued.
 * Test mode: use rzp_test_ keys; no money moves.
 */

export const razorpayConfigured = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID ?? "";

/** The built-in test dialog, used only while no gateway is configured, never in production unless allowed. */
export const testPaymentsAllowed = () =>
  !razorpayConfigured() && (process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_PAYMENTS === "true");

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

export async function createOrder(amountPaise: number, donationId: string, fundId: string): Promise<RazorpayOrder> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: donationId.slice(0, 40),
      notes: { donation_id: donationId, fund_id: fundId },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as RazorpayOrder & { error?: { description?: string } };
  if (!res.ok) throw new Error(`Razorpay order failed: ${json.error?.description ?? res.status}`);
  return json;
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Checkout handler signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "").update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC-SHA256(raw body, webhook secret), header X-Razorpay-Signature. */
export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
