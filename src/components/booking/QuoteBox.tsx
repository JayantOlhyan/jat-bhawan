"use client";

import { useTranslations } from "next-intl";
import type { BookingQuote } from "@/lib/data/types";
import { formatINR } from "@/lib/money";

/** Price + availability summary for a booking request. Server-computed quote only. */
export function QuoteBox({ quote, loading, error }: { quote: BookingQuote | null; loading: boolean; error: string | null }) {
  const t = useTranslations("Booking");
  if (loading) return <p role="status" className="text-ink-soft">{t("checking")}</p>;
  if (error) return <p role="alert" className="rounded-(--radius-card) border border-warn bg-warn-tint p-3 text-warn">{error}</p>;
  if (!quote) return null;
  return (
    <div className="rounded-(--radius-card) border border-line bg-sand/50 p-(--space-md)" aria-live="polite" data-testid="quote">
      <p className={`font-semibold ${quote.available ? "text-success" : "text-error"}`} role={quote.available ? "status" : "alert"}>
        {quote.available ? t("available") : t("unavailable")}
      </p>
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
        <dt>{t("total")}</dt><dd className="text-right font-semibold">{formatINR(quote.totalPaise)}</dd>
        <dt>{t("advance")}</dt><dd className="text-right">{formatINR(quote.advancePaise)}</dd>
        {quote.depositPaise > 0 && (<><dt>{t("deposit")}</dt><dd className="text-right">{formatINR(quote.depositPaise)}</dd></>)}
      </dl>
    </div>
  );
}
