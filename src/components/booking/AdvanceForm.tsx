"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { UpiQr } from "@/components/donate/UpiQr";
import { Field } from "@/components/ui/Field";
import { useFormGuard } from "@/components/ui/useFormGuard";
import { formatINR } from "@/lib/money";
import { UTR_RE } from "@/lib/schemas";

/** The UPI QR for the advance still due, and the UTR the customer sends after paying it. */
export function AdvanceForm({ token, amountPaise, upiId, payee }: { token: string; amountPaise: number; upiId: string; payee: string }) {
  const t = useTranslations("Booking");
  const tv = useTranslations("Validation");
  const tc = useTranslations("Common");
  const router = useRouter();
  const bot = useFormGuard();
  const [utr, setUtr] = useState("");
  const [error, setError] = useState<string>();
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailed(null);
    if (!UTR_RE.test(utr)) return setError(tv("utr"));
    setError(undefined);
    setBusy(true);
    try {
      await bot.ready();
      const res = await fetch("/api/booking/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, utr, ...bot.guard() }),
      });
      const { code } = (await res.json().catch(() => ({}))) as { code?: string };
      // "state": it was already reported, paid or closed; the reloaded page says which.
      if (res.ok || code === "state") return router.refresh();
      if (code === "duplicate_utr") setError(t("utrUsed"));
      else setFailed(code === "rate_limited" ? tc("rateLimited") : t("error"));
    } catch {
      setFailed(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="relative space-y-(--space-md)" data-testid="advance-form">
      {bot.field}
      <p className="text-ink-soft">{t("payHelp", { amount: formatINR(amountPaise) })}</p>
      <UpiQr upiId={upiId} payee={payee} note="Jat Bhawan booking advance" amountRupees={amountPaise / 100} label={t("qrLabel")} payLabel={t("upiPay")} hint={t("upiHint")} />
      <Field label={t("utr")} error={error} required>
        {(p) => <input {...p} name="utr" inputMode="numeric" autoComplete="off" maxLength={12} className="field max-w-xs tabular-nums" value={utr} onChange={(e) => setUtr(e.target.value.replace(/\D/g, ""))} />}
      </Field>
      {failed && <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">{failed}</p>}
      <button type="submit" className="btn btn-primary w-full text-lg" disabled={busy} aria-busy={busy}>{t("submit")}</button>
    </form>
  );
}
