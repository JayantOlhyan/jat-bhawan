"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** UPI payment QR (and a tap-to-pay link on phones) for the trust's UPI id and the chosen amount. */
export function UpiQr({ upiId, payee, amountRupees, label, payLabel }: {
  upiId: string;
  payee: string;
  amountRupees?: number;
  label: string;
  payLabel: string;
}) {
  const params = new URLSearchParams({ pa: upiId, pn: payee, cu: "INR", tn: "Donation" });
  if (amountRupees) params.set("am", String(amountRupees));
  // Some UPI apps show "+" literally and want "@" unescaped in the payee address.
  const link = `upi://pay?${params.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    QRCode.toString(link, { type: "svg", margin: 1, color: { dark: "#1f1a17", light: "#ffffff" } }).then((s) => alive && setSvg(s));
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
      </div>
    </div>
  );
}
