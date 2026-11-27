"use client";

/** Loads Razorpay Checkout on demand and opens it for one order. */

interface CheckoutResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return (loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Could not load Razorpay Checkout"));
    };
    document.head.appendChild(s);
  }));
}

export interface StartedOrder {
  keyId: string;
  orderId: string;
  amountPaise: number;
  trustName: string;
  description: string;
  prefill: { name: string; contact: string; email: string };
}

/** Resolves with the signed response on success, or null when the donor closes the window. */
export async function openCheckout(order: StartedOrder): Promise<CheckoutResponse | null> {
  await loadScript();
  return new Promise((resolve) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: "INR",
      name: order.trustName,
      description: order.description,
      prefill: order.prefill,
      theme: { color: "#7a1f1f" },
      handler: (resp: CheckoutResponse) => resolve(resp),
      modal: { ondismiss: () => resolve(null), confirm_close: true },
    });
    rzp.open();
  });
}
