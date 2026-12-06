"use client";

import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { isValidUpiId, upiPayLink } from "@/lib/upi";

/**
 * QR + "open UPI app" link for the trust's own UPI ID, with the amount filled in.
 * Shown when Settings → Payments is on "UPI (manual)". If no valid UPI ID is set
 * yet, a clear placeholder is shown instead of a broken QR.
 */
export function UpiPayBox({ upiId, payeeName, amountRupees, note }: { upiId?: string; payeeName: string; amountRupees?: number; note: string }) {
  const t = useTranslations("Donate");
  const valid = isValidUpiId(upiId);
  const link = valid ? upiPayLink({ upiId: upiId!, payeeName, amountRupees, note }) : "";
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!link) return;
    let alive = true;
    QRCode.toDataURL(link, { margin: 1, width: 384, errorCorrectionLevel: "M", color: { dark: "#3b0d0c", light: "#ffffff" } })
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [link]);

  if (!valid) {
    return (
      <div role="img" aria-label={t("qrPending")} data-testid="upi-qr-placeholder" className="flex size-48 items-center justify-center rounded-(--radius-card) border-2 border-dashed border-brass bg-sand p-3 text-center text-ink-soft">
        {t("qrPending")}
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upiId!.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the ID is still visible to copy by hand */
    }
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center" data-testid="upi-qr">
      <div className="size-48 shrink-0 rounded-(--radius-card) border border-brass bg-white p-2">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element -- data: URL, nothing to optimise
          <img src={qr} alt={t("qrAlt")} width={176} height={176} className="size-full" />
        ) : (
          <div className="size-full animate-pulse bg-sand" aria-hidden />
        )}
      </div>
      <div className="space-y-2">
        <p className="text-ink-soft">{t("upiIdLabel")}</p>
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold tabular-nums break-all" data-testid="upi-id">{upiId}</span>
          <button type="button" onClick={copy} className="btn btn-quiet min-h-9 px-2 text-[0.9rem]">
            {copied ? t("copied") : t("copy")}
          </button>
        </p>
        {/* Phones: opens GPay / PhonePe / Paytm directly with everything filled in. */}
        <a href={link} className="btn btn-primary min-h-11 md:hidden">{t("openUpiApp")}</a>
      </div>
    </div>
  );
}
