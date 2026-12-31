"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AnimatedAmount } from "@/components/motion/AnimatedAmount";
import { BrassRule } from "@/components/site/BrassRule";
import { Field } from "@/components/ui/Field";
import { useFormGuard } from "@/components/ui/useFormGuard";
import { LineIcon } from "@/components/ui/LineIcon";
import { ICONS } from "@/lib/brand";
import { Link, useRouter } from "@/i18n/navigation";
import type { Fund, TrustSettings } from "@/lib/data/types";
import { pick, type AppLocale } from "@/lib/format";
import { DONATION_PRESETS_RUPEES, formatINR, rupeesToPaise } from "@/lib/money";
import { openCheckout, type StartedOrder } from "@/lib/payments/checkout";
import {
  donationFormSchema,
  MAX_ONLINE_DONATION_RUPEES,
  upiMissing,
  type DonationFormInput,
  type DonationFormValues,
} from "@/lib/schemas";
import { TreasurerCard } from "./TreasurerCard";
import { TestPaymentDialog } from "./TestPaymentDialog";
import { UpiQr } from "./UpiQr";

export function DonateForm({
  funds,
  trust,
  initialUpiManual,
}: {
  funds: Fund[];
  trust: TrustSettings;
  initialUpiManual: boolean;
}) {
  const t = useTranslations("Donate");
  const tv = useTranslations("Validation");
  const tCommon = useTranslations("Common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();

  // Trust setting (Admin → Settings): manual UPI (QR + UTR) instead of the online gateway.
  const upiManual = initialUpiManual;
  // Manual UPI on but no UPI ID yet: nothing to pay to, so the form can't be sent.
  const closed = upiMissing({ upiManual, upiId: trust.upiId });

  const bot = useFormGuard();
  const schema = donationFormSchema({ has80g: trust.has80g, upiManual });
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<DonationFormInput, unknown, DonationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fundId: funds[0]?.id ?? "",
      amountRupees: 1100,
      display: "full",
      donorName: "",
      donorFatherName: "",
      donorVillage: "",
      donorGotra: "",
      donorMobile: "",
      donorEmail: "",
      donorPan: "",
      utr: "",
    },
    mode: "onTouched",
    shouldFocusError: false,
  });

  const formRef = useRef<HTMLFormElement>(null);
  // After a failed submit, focus the first field in error. The error markers can paint a render
  // after onInvalid runs (react-hook-form updates its errors on its own schedule), so wait until
  // one is on screen rather than looking once and finding nothing.
  const errorCount = Object.keys(errors).length;
  const [focusPending, setFocusPending] = useState(0);
  const handled = useRef(0);
  const focusFirstError = () => setFocusPending((n) => n + 1);
  useEffect(() => {
    if (!focusPending || handled.current === focusPending) return;
    const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!el) return;
    handled.current = focusPending;
    el.focus();
  }, [focusPending, errorCount]);

  const amount = useWatch({ control, name: "amountRupees" });
  const fundId = useWatch({ control, name: "fundId" });
  // Rupees chosen on the home page's slip (?amount=). Read in the browser, so /donate itself is a static page.
  const chosen = useSyncExternalStore(noSubscribe, amountFromUrl, () => null);
  useEffect(() => {
    if (chosen) setValue("amountRupees", chosen);
  }, [chosen, setValue]);
  // null until the visitor touches the amount: then a non-preset ?amount= shows in the "other amount" box.
  const [typed, setTyped] = useState<string | null>(null);
  const custom = typed ?? (chosen && !(DONATION_PRESETS_RUPEES as readonly number[]).includes(chosen) ? String(chosen) : "");
  const setCustom = setTyped;
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountOk = typeof amount === "number" && Number.isInteger(amount) && amount >= 1 && amount <= MAX_ONLINE_DONATION_RUPEES;
  const overMax = typeof amount === "number" && amount > MAX_ONLINE_DONATION_RUPEES;
  const amountLabel = amountOk ? formatINR(rupeesToPaise(amount)) : "";
  const fund = funds.find((f) => f.id === fundId);
  const fundLabel = fund ? pick(locale, fund.nameHi, fund.nameEn) : "";
  const err = (key?: string) => (key ? tv(key as Parameters<typeof tv>[0]) : undefined);

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error ?? `HTTP ${res.status}`), { code: json.code as string | undefined });
    return json;
  };
  const toSuccess = (id: string) => router.push({ pathname: "/donate/success", query: { id } });

  const onSubmit = async (v: DonationFormValues) => {
    if (closed) return;
    setError(null);
    setFailed(false);
    try {
      await bot.ready();
      const started = (await post("/api/donate", { ...v, ...bot.guard() })) as { id: string; mode: "upi" | "test" | "razorpay" } & Partial<StartedOrder>;
      if (started.mode === "upi") return toSuccess(started.id);
      if (started.mode === "test") return setPendingId(started.id);

      // Razorpay: the server checks the signed response before issuing a receipt.
      setBusy(true);
      const resp = await openCheckout({ ...(started as StartedOrder), description: fundLabel });
      if (!resp) {
        await post("/api/donate/cancel", { id: started.id }).catch(() => {});
        setBusy(false);
        setFailed(true);
        return;
      }
      await post("/api/donate/verify", { id: started.id, ...resp });
      toSuccess(started.id);
    } catch (e) {
      console.error(e);
      setBusy(false);
      const code = (e as { code?: string }).code;
      setError(code === "duplicate_utr" ? t("utrUsed") : code === "no_upi" ? t("closedBody") : code === "rate_limited" ? tCommon("rateLimited") : t("error"));
    }
  };

  // Built-in test payment (development, no gateway configured).
  const onPaySuccess = async () => {
    if (!pendingId) return;
    setBusy(true);
    try {
      await post("/api/donate/test", { id: pendingId, outcome: "success" });
      toSuccess(pendingId);
    } catch (e) {
      console.error(e);
      setError(t("error"));
      setBusy(false);
      setPendingId(null);
    }
  };

  const onPayFailure = async () => {
    if (!pendingId) return;
    setBusy(true);
    try {
      await post("/api/donate/test", { id: pendingId, outcome: "failure" });
    } finally {
      setBusy(false);
      setPendingId(null);
      setFailed(true);
    }
  };

  const onPayCancel = async () => {
    // Leaving the gateway is treated as a failed attempt; it never shows publicly.
    await onPayFailure();
  };

  const displayOptions = [
    ["full", t("displayFull")],
    ["hide_amount", t("displayHide")],
    ["anonymous", t("displayAnon")],
  ] as const;
  const display = useWatch({ control, name: "display" });
  const displayLabel = displayOptions.find(([v]) => v === display)?.[1] ?? "";
  const customActive = custom !== "";
  const amountError = overMax ? undefined : err(errors.amountRupees?.message);

  // "₹2,100 दान करें": the amount part counts to each new value.
  const submitLabel = (() => {
    if (closed) return t("closedButton");
    if (upiManual) return t("submitUpi");
    if (!amountOk) return t("submitNoAmount");
    const [before, after] = t("submit", { amount: "\u0001" }).split("\u0001");
    return (
      <>
        {before}
        <AnimatedAmount paise={rupeesToPaise(amount)} />
        {after}
      </>
    );
  })();

  const stepHead = (n: number, id: string, text: string) => (
    <>
      <BrassRule step={n} />
      <h2 id={id} className="mt-(--space-sm) text-[1.45rem] leading-snug">{text}</h2>
    </>
  );

  return (
    <>
      <div className="mx-auto grid max-w-[640px] gap-(--space-xl) lg:max-w-none lg:grid-cols-[minmax(0,640px)_minmax(0,300px)] lg:justify-center lg:gap-(--space-2xl)">
        <form ref={formRef} onSubmit={handleSubmit(onSubmit, focusFirstError)} noValidate className="relative min-w-0 space-y-(--space-xl) max-md:pb-24" data-testid="donate-form">
          {bot.field}
          {closed && (
            <div role="status" className="rounded-(--radius-card) border border-brass bg-sand p-4 md:p-6" data-testid="donate-closed">
              <p className="font-heading text-xl text-maroon">{t("closedTitle")}</p>
              <p className="mt-2">{t("closedBody")}</p>
              <Link href="/contact" className="btn btn-outline mt-4">{t("closedContact")}</Link>
            </div>
          )}
          {failed && (
            <div role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-4 font-medium text-error" data-testid="pay-failed-msg">
              {t("retryFailed")}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-(--radius-card) border border-error bg-error-tint p-4 text-error">
              {error}
            </div>
          )}

          {/* 1. Fund + amount */}
          <section aria-labelledby="step-amount" className="space-y-(--space-md)">
            {stepHead(1, "step-amount", t("stepAmount"))}
            <Field label={t("fund")} error={err(errors.fundId?.message)} required>
              {(p) => (
                <select {...p} {...register("fundId")} className="field">
                  {funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {pick(locale, f.nameHi, f.nameEn)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <div>
              <p id="amount-label" className="field-label">
                {t("amount")} <span aria-hidden="true" className="text-maroon">*</span>
              </p>
              <div className="grid grid-cols-3 gap-(--space-xs) sm:gap-(--space-sm)">
                <div role="radiogroup" aria-labelledby="amount-label" className="contents">
                  {DONATION_PRESETS_RUPEES.map((r) => {
                    const active = !custom && amount === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setCustom("");
                          setValue("amountRupees", r, { shouldValidate: true });
                        }}
                        className="chip max-[380px]:text-base"
                      >
                        {formatINR(rupeesToPaise(r))}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label htmlFor="custom-amount" className="sr-only">{t("custom")}</label>
                  <input
                    id="custom-amount"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={t("customPlaceholder")}
                    aria-invalid={!!amountError}
                    aria-describedby={amountError ? "amount-err" : undefined}
                    className={`chip w-full min-w-0 px-(--space-sm) text-center placeholder:text-[0.9rem] placeholder:font-medium placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-maroon ${
                      customActive ? "border-maroon bg-surface shadow-(--shadow-glow)" : ""
                    }`}
                    value={custom}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^\d]/g, "").slice(0, 9);
                      setCustom(raw);
                      setValue("amountRupees", raw ? Number(raw) : (Number.NaN as number), { shouldValidate: true });
                    }}
                    data-testid="custom-amount"
                  />
                </div>
              </div>
              {amountError && (
                <p id="amount-err" role="alert" className="field-error">{amountError}</p>
              )}
            </div>
            {overMax && (
              <TreasurerCard amountRupees={amount} contact={trust.contact} />
            )}
          </section>

          {/* 2. Donor */}
          <section aria-labelledby="step-details" className="space-y-(--space-md)">
            {stepHead(2, "step-details", t("donorDetails"))}
            <div className="grid gap-(--space-md)">
              <Field label={t("name")} error={err(errors.donorName?.message)} required>
                {(p) => <input {...p} {...register("donorName")} autoComplete="name" className="field" />}
              </Field>
              <Field label={t("fatherName")} error={err(errors.donorFatherName?.message)} required>
                {(p) => <input {...p} {...register("donorFatherName")} className="field" />}
              </Field>
              <Field label={t("village")} error={err(errors.donorVillage?.message)} required>
                {(p) => <input {...p} {...register("donorVillage")} className="field" />}
              </Field>
              <Field label={t("gotra")} error={err(errors.donorGotra?.message)}>
                {(p) => <input {...p} {...register("donorGotra")} className="field" />}
              </Field>
              <Field label={t("mobile")} hint={t("mobileHint")} error={err(errors.donorMobile?.message)} required>
                {(p) => <input {...p} {...register("donorMobile")} type="tel" inputMode="tel" autoComplete="tel-national" className="field tabular-nums" />}
              </Field>
              <Field label={t("email")} error={err(errors.donorEmail?.message)}>
                {(p) => <input {...p} {...register("donorEmail")} type="email" autoComplete="email" className="field" />}
              </Field>
              {trust.has80g && (
                <Field label={t("pan")} error={err(errors.donorPan?.message)}>
                  {(p) => <input {...p} {...register("donorPan")} autoCapitalize="characters" className="field uppercase" />}
                </Field>
              )}
            </div>
          </section>

          {upiManual && !closed && (
            <fieldset className="card space-y-4 p-4 md:p-6" data-testid="upi-manual">
              <legend className="float-left mb-2 w-full font-heading text-xl text-maroon">{t("upiTitle")}</legend>
              <p className="clear-both text-ink-soft">{t("upiHelp")}</p>
              <UpiQr upiId={trust.upiId ?? ""} payee={trust.nameEn} note="Jat Bhawan donation" amountRupees={amountOk ? amount : undefined} label={t("qrLabel")} payLabel={t("upiPay")} hint={t("upiHint")} />
              <Field label={t("utr")} error={err(errors.utr?.message)} required>
                {(p) => <input {...p} {...register("utr")} inputMode="numeric" maxLength={12} className="field max-w-xs tabular-nums" />}
              </Field>
            </fieldset>
          )}

          {/* 3. Display choice, consent */}
          <section aria-labelledby="step-display" className="space-y-(--space-md)">
            {stepHead(3, "step-display", t("stepDisplay"))}
            <fieldset>
              <legend className="field-label">{t("display")}</legend>
              <div className="mt-(--space-2xs) grid overflow-hidden rounded-(--radius-card) border border-brass bg-surface sm:grid-cols-3">
                {displayOptions.map(([value, label], i) => (
                  <label
                    key={value}
                    className={`flex min-h-14 cursor-pointer items-center justify-center px-(--space-sm) py-(--space-xs) text-center text-[0.95rem] leading-snug font-medium has-[:checked]:bg-maroon has-[:checked]:text-ivory has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-ivory ${
                      i ? "border-t border-line sm:border-t-0 sm:border-l" : ""
                    }`}
                  >
                    <input type="radio" value={value} {...register("display")} className="sr-only" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="flex cursor-pointer items-start gap-(--space-sm) pt-(--space-xs)">
              <input type="checkbox" {...register("consent")} className="mt-0.5 size-6 shrink-0 accent-maroon" aria-invalid={!!errors.consent} aria-describedby={errors.consent ? "consent-err" : undefined} />
              <span>{t("consent")}</span>
            </label>
            {errors.consent && (
              <p id="consent-err" role="alert" className="field-error">
                {err(errors.consent.message)}
              </p>
            )}
            <p className="flex items-start gap-(--space-sm) text-ink-soft">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sand text-brass-deep">
                <LineIcon name="lock" className="size-[18px]" />
              </span>
              <span className="pt-0.5">{t("reassure")}</span>
            </p>
            <p className="small-print">{t("disclaimer")}</p>
          </section>

          {/* Phones: a pay bar fixed to the bottom of the screen (the form keeps room for it). Desktop: the button ends the form. */}
          <div data-paybar className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-(--z-sticky) max-md:border-t max-md:border-line max-md:bg-ivory max-md:px-(--gutter) max-md:pt-(--space-xs) max-md:pb-[max(var(--space-xs),env(safe-area-inset-bottom))]">
            <button
              type="submit"
              className="btn btn-primary relative min-h-14 w-full gap-(--space-sm) text-lg md:w-auto md:px-(--space-2xl)"
              disabled={isSubmitting || busy || overMax || closed}
              aria-busy={isSubmitting || busy}
              data-testid="donate-submit"
            >
              <span>{submitLabel}</span>
              <Image src={ICONS.diya} alt="" width={36} height={36} sizes="36px" className="-my-2 size-9 md:hidden" />
            </button>
          </div>
        </form>

        {/* Desktop: a short summary beside the form. */}
        <aside className="hidden lg:block">
          <div className="card-raised sticky top-28 p-(--space-lg) text-center">
            <Image src={ICONS.diya} alt="" width={64} height={64} sizes="64px" className="mx-auto size-16" />
            <p className="mt-(--space-xs) font-semibold text-muted">{t("summaryTitle")}</p>
            <p className="figure mt-(--space-2xs) text-[2rem] text-maroon">
              {amountOk ? <AnimatedAmount paise={rupeesToPaise(amount)} /> : "—"}
            </p>
            <p className="mt-(--space-xs) text-ink-soft">{fundLabel}</p>
            <hr className="my-(--space-md) border-0 border-t border-line" />
            <p className="text-sm text-ink-soft">{displayLabel}</p>
          </div>
        </aside>
      </div>

      <TestPaymentDialog
        open={pendingId !== null}
        amountLabel={amountLabel}
        summary={t("summary", { amount: amountLabel, fund: fundLabel })}
        busy={busy}
        onSuccess={onPaySuccess}
        onFailure={onPayFailure}
        onCancel={onPayCancel}
      />
    </>
  );
}

const noSubscribe = () => () => {};
function amountFromUrl(): number | null {
  const n = Number(new URLSearchParams(window.location.search).get("amount"));
  // Above the online limit too: the form then shows the Treasurer in place of the payment.
  return Number.isInteger(n) && n >= 1 && n <= 999_999_999 ? n : null;
}
