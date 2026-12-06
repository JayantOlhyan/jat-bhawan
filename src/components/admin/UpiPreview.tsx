"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { isValidUpiId, upiPayLink } from "@/lib/upi";

/** Admin-only preview of the donate-page QR (₹1), so the office can test-scan it before going live. */
export function UpiPreview({ upiId, payeeName }: { upiId: string; payeeName: string }) {
  const valid = isValidUpiId(upiId);
  const link = valid ? upiPayLink({ upiId, payeeName, amountRupees: 1, note: "Test" }) : "";
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!link) return;
    let alive = true;
    QRCode.toDataURL(link, { margin: 1, width: 256 }).then((u) => alive && setQr(u)).catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [link]);
  if (!valid) return <p className="text-[0.9rem] text-ink-soft">Add the trust&apos;s UPI ID to show the QR on the donate page. Until then donors see “QR coming soon”.</p>;
  return (
    <div className="flex items-center gap-4 rounded border border-line p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL */}
      {qr && <img src={qr} alt="Test QR for ₹1" width={128} height={128} className="size-32 bg-white" />}
      <p className="text-[0.9rem] text-ink-soft">
        Test before launch: scan this with a phone, pay ₹1, and check the name shown in the UPI app is the trust&apos;s. On the donate page the amount is filled in automatically.
      </p>
    </div>
  );
}
