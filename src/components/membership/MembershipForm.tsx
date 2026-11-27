"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { track } from "@/lib/analytics";
import { getRepos, isLive } from "@/lib/data";
import type { MembershipPlan } from "@/lib/data/types";
import { pick, type AppLocale } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { MOBILE_RE, normaliseMobile } from "@/lib/schemas";

const MAX = 3 * 1024 * 1024;

export function MembershipForm({ plans }: { plans: MembershipPlan[] }) {
  const t = useTranslations("Membership");
  const tv = useTranslations("Validation");
  const locale = useLocale() as AppLocale;
  const [v, setV] = useState({ planId: plans[0]?.id ?? "", name: "", nameHi: "", fatherName: "", gotra: "", village: "", dob: "", address: "", phone: "", email: "", proposerName: "", consentDisplay: true, declaration: false });
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<false | "upload" | "send">(false);
  const [done, setDone] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((o) => ({ ...o, [k]: val }));

  if (!plans.length) return <p className="text-ink-soft">{t("none")}</p>;
  if (done) {
    return (
      <div className="rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid="membership-done">
        <h3 className="font-heading text-2xl font-normal text-maroon">{t("sentTitle")}</h3>
        <p className="mt-3 text-lg">{t("sentBody", { no: done })}</p>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    for (const k of ["name", "fatherName", "village"] as const) if (v[k].trim().length < 2) next[k] = tv("name");
    if (!MOBILE_RE.test(normaliseMobile(v.phone))) next.phone = tv("mobile");
    if (v.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) next.email = tv("email");
    if (photo && (photo.size > MAX || !/^image\/(jpeg|png|webp)$/.test(photo.type))) next.photo = t("photoError");
    if (!v.declaration) next.declaration = tv("consent");
    setErrors(next);
    if (Object.keys(next).length) return;
    setFailed(null);
    try {
      let photoPath: string | undefined;
      if (photo && isLive) {
        setBusy("upload");
        const fd = new FormData();
        fd.append("file", photo);
        const res = await fetch("/api/membership/photo", { method: "POST", body: fd });
        if (!res.ok) throw new Error(t("photoError"));
        photoPath = ((await res.json()) as { path: string }).path;
      }
      setBusy("send");
      const r = await getRepos().membership.apply({
        planId: v.planId, name: v.name.trim(), nameHi: v.nameHi.trim() || undefined, fatherName: v.fatherName.trim(), gotra: v.gotra.trim() || undefined,
        village: v.village.trim(), dob: v.dob || undefined, address: v.address.trim() || undefined, phone: normaliseMobile(v.phone),
        email: v.email.trim() || undefined, proposerName: v.proposerName.trim() || undefined, consentDisplay: v.consentDisplay, photo: photoPath,
      });
      setDone(r.id.slice(0, 8).toUpperCase());
      track("membership_apply", { plan: v.planId });
    } catch (err) {
      setFailed(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const text = (k: "name" | "nameHi" | "fatherName" | "gotra" | "village" | "address" | "proposerName", label: string, required = false, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`m-${k}`} className="field-label">{label}{required ? " *" : ""}</label>
      <input id={`m-${k}`} className="field" value={v[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `m-${k}-err` : undefined} maxLength={k === "address" ? 200 : 80} {...extra} />
      {errors[k] && <p id={`m-${k}-err`} className="field-error">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid="membership-form">
      <fieldset>
        <legend className="field-label">{t("plan")} *</legend>
        <div className="grid gap-2">
          {plans.map((p) => (
            <label key={p.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-(--radius-card) border p-3 ${v.planId === p.id ? "border-maroon bg-sand" : "border-line"}`}>
              <span className="flex items-center gap-3">
                <input type="radio" name="plan" value={p.id} checked={v.planId === p.id} onChange={() => set("planId", p.id)} />
                <span>{pick(locale, p.nameHi, p.nameEn)}</span>
              </span>
              <span className="font-semibold tabular-nums">{formatINR(p.feePaise)}</span>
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
          <input id="m-dob" type="date" className="field" value={v.dob} onChange={(e) => set("dob", e.target.value)} />
        </div>
        <div>
          <label htmlFor="m-phone" className="field-label">{t("phone")} *</label>
          <input id="m-phone" type="tel" inputMode="tel" autoComplete="tel-national" className="field" value={v.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "m-phone-err" : undefined} />
          {errors.phone && <p id="m-phone-err" className="field-error">{errors.phone}</p>}
        </div>
        <div>
          <label htmlFor="m-email" className="field-label">{t("email")}</label>
          <input id="m-email" type="email" autoComplete="email" className="field" value={v.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "m-email-err" : undefined} />
          {errors.email && <p id="m-email-err" className="field-error">{errors.email}</p>}
        </div>
      </div>
      {text("address", t("address"), false, { autoComplete: "street-address" })}
      {text("proposerName", t("proposer"))}
      <div>
        <label htmlFor="m-photo" className="field-label">{t("photo")}</label>
        <input id="m-photo" type="file" accept="image/jpeg,image/png,image/webp" className="field" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} aria-invalid={!!errors.photo} aria-describedby={errors.photo ? "m-photo-err" : undefined} />
        {errors.photo && <p id="m-photo-err" className="field-error">{errors.photo}</p>}
      </div>
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1.5" checked={v.consentDisplay} onChange={(e) => set("consentDisplay", e.target.checked)} />
        <span>{t("consent")}</span>
      </label>
      <div>
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1.5" checked={v.declaration} onChange={(e) => set("declaration", e.target.checked)} aria-invalid={!!errors.declaration} />
          <span>{t("declaration")} *</span>
        </label>
        {errors.declaration && <p className="field-error">{errors.declaration}</p>}
      </div>
      {failed && <p role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-3 font-medium text-error">{failed}</p>}
      <button type="submit" className="btn btn-primary w-full text-lg" disabled={!!busy}>{busy === "upload" ? t("uploading") : t("submit")}</button>
    </form>
  );
}
