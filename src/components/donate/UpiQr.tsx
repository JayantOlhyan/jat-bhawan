"use client";

import { useEffect, useState } from "react";

/** upi://pay link: pa, pn, am (two decimals), cu=INR, tn. */
export function upiLink({ upiId, payee, note, amountRupees }: { upiId: string; payee: string; note: string; amountRupees?: number }): string {
  const params = new URLSearchParams({ pa: upiId.trim(), pn: payee });
  if (amountRupees) params.set("am", amountRupees.toFixed(2));
  params.set("cu", "INR");
  params.set("tn", note);
  // Some UPI apps show "+" literally and want "@" unescaped in the payee address.
  return `upi://pay?${params.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
}

/** UPI payment QR (and a tap-to-pay link on phones) for the trust's UPI id and the chosen amount. */
export function UpiQr({ upiId, payee, note, amountRupees, label, payLabel, hint }: {
  upiId: string;
  payee: string;
  /** Shown in the payer's UPI app and bank statement (tn). */
  note: string;
  amountRupees?: number;
  label: string;
  payLabel: string;
  /** "If your UPI app refuses, scan the QR instead." */
  hint: string;
}) {
  const link = upiLink({ upiId, payee, note, amountRupees });
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // The QR library loads only when a QR is actually shown (the UPI option), not with the form.
    import("qrcode")
      .then(({ default: QRCode }) => QRCode.toString(link, { type: "svg", margin: 1, color: { dark: "#1f1a17", light: "#ffffff" } }))
      .then((s) => alive && setSvg(s), (err: unknown) => console.error(err));
    return () => {
      alive = false;
    };
  }, [link]);

  return (
    <div className="flex flex-wrap items-center gap-(--space-md)">
      <div role="img" aria-label={label} className="size-48 overflow-hidden rounded-(--radius-card) border border-brass bg-white p-2" dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
      <div className="space-y-(--space-xs)">
        <p className="font-medium tabular-nums break-all">{upiId}</p>
        <a href={link} className="btn btn-outline md:hidden">{payLabel}</a>
        <p className="small-print max-w-[16rem] md:hidden">{hint}</p>
      </div>
    </div>
  );
}
