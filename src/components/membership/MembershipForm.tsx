"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { UpiQr } from "@/components/donate/UpiQr";
import { SuccessCheck } from "@/components/ui/SuccessCheck";
import { useFormGuard } from "@/components/ui/useFormGuard";
import { track } from "@/lib/analytics";
import type { MembershipPlan } from "@/lib/data/types";
import { pick, type AppLocale } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { membershipFormSchema } from "@/lib/schemas";

const MAX = 5 * 1024 * 1024;
type Fields = {
  planId: string; name: string; nameHi: string; fatherName: string; gotra: string; village: string;
  dob: string; address: string; mobile: string; email: string; proposerName: string; utr: string;
  consentDisplay: boolean; consent: boolean;
};

/**
 * Public membership application. Sends multipart to /api/membership/apply
 * (fields + optional photo). With UPI QR mode on and a paid plan, the fee is
 * paid by QR and the UTR is required; otherwise the fee is paid at the office.
 * `upiId` is set only when UPI QR mode is on. `payDown`: UPI QR mode is on but the
 * trust has no UPI ID yet, so online payment is shown as under maintenance.
 */
export function MembershipForm({ plans, upiId, payDown = false, payee }: { plans: MembershipPlan[]; upiId?: string; payDown?: boolean; payee: string }) {
  const t = useTranslations("Membership");
  const tv = useTranslations("Validation");
  const tCommon = useTranslations("Common");
  const bot = useFormGuard();
  const locale = useLocale() as AppLocale;
  const [v, setV] = useState<Fields>({
    planId: plans[0]?.id ?? "", name: "", nameHi: "", fatherName: "", gotra: "", village: "", dob: "", address: "",
    mobile: "", email: "", proposerName: "", utr: "", consentDisplay: true, consent: false,
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const set = <K extends keyof Fields>(k: K, val: Fields[K]) => setV((o) => ({ ...o, [k]: val }));

  if (!plans.length) return <p className="text-ink-soft">{t("none")}</p>;
  if (done) {
    return (
      <div className="reveal-in rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid="membership-done">
        <h3 className="flex items-center gap-(--space-sm) font-heading text-2xl font-normal text-maroon">
          <SuccessCheck />
          <span className="min-w-0">{t("sentTitle")}</span>
        </h3>
        <p className="mt-3 text-lg">{t("sentBody", { no: done })}</p>
      </div>
    );
  }

  const plan = plans.find((p) => p.id === v.planId) ?? plans[0];
  const paid = plan.feePaise > 0;
  const byUpi = paid && !!upiId;
  const amount = formatINR(plan.feePaise);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = membershipFormSchema({ needsUtr: byUpi }).safeParse(v);
    const next: Record<string, string> = {};
    if (!parsed.success) {
      for (const i of parsed.error.issues) {
        const k = String(i.path[0]);
        next[k] ??= tv(i.message as Parameters<typeof tv>[0]);
      }
    }
    if (photo && (photo.size > MAX || !/^image\/(jpeg|png|webp)$/.test(photo.type))) next.photo = t("photoError");
    setErrors(next);
    if (Object.keys(next).length || !parsed.success) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid="membership-form"] [aria-invalid="true"]')?.focus());
      return;
    }
    setFailed(null);
    setBusy(true);
    try {
      const fd = new FormData();
      await bot.ready();
      fd.append("data", JSON.stringify({ ...v, ...bot.guard() }));
      if (photo) fd.append("photo", photo);
      const res = await fetch("/api/membership/apply", { method: "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { id?: string; code?: string; error?: string };
      if (!res.ok || !json.id) {
        if (json.code === "duplicate_utr") setErrors({ utr: t("utrUsed") });
        else if (json.code === "photo") setErrors({ photo: t("photoError") });
        else if (json.code === "rate_limited") setFailed(tCommon("rateLimited"));
        else setFailed(t("error"));
        return;
      }
      setDone(json.id.slice(0, 8).toUpperCase());
      track("membership_apply", { plan: v.planId });
    } catch {
      setFailed(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const err = (k: string) => (errors[k] ? <p id={`m-${k}-err`} className="field-error">{errors[k]}</p> : null);
  const aria = (k: string) => ({ "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `m-${k}-err` : undefined });
  const text = (k: "name" | "nameHi" | "fatherName" | "gotra" | "village" | "address" | "proposerName", label: string, required = false, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`m-${k}`} className="field-label">{label}{required ? " *" : ""}</label>
      <input id={`m-${k}`} className="field" value={v[k]} onChange={(e) => set(k, e.target.value)} maxLength={k === "address" ? 300 : 80} {...aria(k)} {...extra} />
      {err(k)}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="relative space-y-4" data-testid="membership-form">
      {bot.field}
      <fieldset>
        <legend className="field-label">{t("plan")} *</legend>
        <div className="grid gap-2">
          {plans.map((p) => (
            <label key={p.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-(--radius-card) border p-3 ${v.planId === p.id ? "border-maroon bg-sand" : "border-line"}`}>
              <span className="flex items-center gap-3">
                <input type="radio" name="plan" className="size-6 shrink-0 accent-maroon" value={p.id} checked={v.planId === p.id} onChange={() => set("planId", p.id)} />
                <span>{pick(locale, p.nameHi, p.nameEn)}</span>
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">{p.feePaise ? formatINR(p.feePaise) : t("free")}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("name", t("name"), true, { autoComplete: "name" })}
        {text("nameHi", t("nameHi"), false, { lang: "hi" })}
        {text("fatherName", t("father"), true)}
        {text("gotra", t("gotra"))}
        {text("village", t("village"), true)}
        <div>
          <label htmlFor="m-dob" className="field-label">{t("dob")}</label>
          <input id="m-dob" type="date" className="field" value={v.dob} onChange={(e) => set("dob", e.target.value)} {...aria("dob")} />
          {err("dob")}
        </div>
        <div>
          <label htmlFor="m-mobile" className="field-label">{t("phone")} *</label>
          <input id="m-mobile" type="tel" inputMode="tel" autoComplete="tel-national" className="field" value={v.mobile} onChange={(e) => set("mobile", e.target.value)} {...aria("mobile")} />
          {err("mobile")}
        </div>
        <div>
          <label htmlFor="m-email" className="field-label">{t("email")}</label>
          <input id="m-email" type="email" autoComplete="email" className="field" value={v.email} onChange={(e) => set("email", e.target.value)} {...aria("email")} />
          {err("email")}
        </div>
      </div>
      {text("address", t("address"), true, { autoComplete: "street-address" })}
      {text("proposerName", t("proposer"))}
      <div>
        <label htmlFor="m-photo" className="field-label">{t("photo")}</label>
        <input id="m-photo" type="file" accept="image/jpeg,image/png,image/webp" className="field" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} {...aria("photo")} />
        {err("photo")}
      </div>

      {paid && (
        byUpi ? (
          <fieldset className="card space-y-4 p-4" data-testid="membership-upi">
            <legend className="float-left mb-2 w-full font-heading text-xl text-maroon">{t("payTitle")}</legend>
            <p className="clear-both text-ink-soft">{t("payHelp", { amount })}</p>
            <UpiQr upiId={upiId!} payee={payee} note="Jat Bhawan membership" amountRupees={plan.feePaise / 100} label={t("qrLabel")} payLabel={t("upiPay")} hint={t("upiHint")} />
            <div>
              <label htmlFor="m-utr" className="field-label">{t("utr")} *</label>
              <input id="m-utr" inputMode="numeric" maxLength={12} className="field max-w-xs tabular-nums" value={v.utr} onChange={(e) => set("utr", e.target.value.replace(/\D/g, ""))} {...aria("utr")} />
              {err("utr")}
            </div>
          </fieldset>
        ) : (
          <div className="rounded-(--radius-card) border border-line bg-sand p-3" data-testid="membership-pay-office">
            {payDown && <p className="mb-1 font-semibold text-maroon">{t("payDown")}</p>}
            <p>{t("payOffice", { amount })}</p>
          </div>
        )
      )}

      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-maroon" checked={v.consentDisplay} onChange={(e) => set("consentDisplay", e.target.checked)} />
        <span>{t("consent")}</span>
      </label>
      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-maroon" checked={v.consent} onChange={(e) => set("consent", e.target.checked)} {...aria("consent")} />
          <span>{t("declaration")} *</span>
        </label>
        {err("consent")}
      </div>
      {failed && <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">{failed}</p>}
      <button type="submit" className="btn btn-primary w-full text-lg" disabled={busy} aria-busy={busy}>{t("submit")}</button>
    </form>
  );
}
