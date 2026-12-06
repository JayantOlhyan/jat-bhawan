/**
 * UPI-manual fallback helpers (used while the payment gateway is not live).
 *
 * The QR on the donate page encodes a standard `upi://pay` link, so any UPI
 * app (GPay, PhonePe, Paytm, BHIM) opens with the trust's UPI ID, name and
 * the chosen amount already filled in.
 */

/** A VPA looks like `name@bank`. Loose on purpose: banks use many handles. */
export function isValidUpiId(id: string | undefined | null): id is string {
  return !!id && /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test(id.trim());
}

/** 12-digit UPI transaction reference (UTR / RRN). */
export const UTR_PATTERN = /^\d{12}$/;

export function upiPayLink(opts: { upiId: string; payeeName: string; amountRupees?: number; note?: string }): string {
  const p = new URLSearchParams();
  p.set("pa", opts.upiId.trim());
  // Keep the name short and plain; some apps reject long or unusual names.
  p.set("pn", opts.payeeName.replace(/[^\p{L}\p{N} .&-]/gu, "").slice(0, 50));
  if (opts.amountRupees && Number.isInteger(opts.amountRupees) && opts.amountRupees > 0) {
    p.set("am", opts.amountRupees.toFixed(2));
  }
  p.set("cu", "INR");
  if (opts.note) p.set("tn", opts.note.replace(/[^\p{L}\p{N} .-]/gu, "").slice(0, 60));
  // URLSearchParams encodes spaces as "+", which some UPI apps show literally.
  return `upi://pay?${p.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
}

/** Error message marker for a UTR that is already used by another live donation. */
export const DUPLICATE_UTR = "DUPLICATE_UTR";
