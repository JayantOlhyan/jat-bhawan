"use client";

import { useLocale, useTranslations } from "next-intl";
import { SuccessCheck } from "@/components/ui/SuccessCheck";
import { Link } from "@/i18n/navigation";
import type { HoldResult } from "@/lib/data/repos";
import { formatDate, whatsappLink, type AppLocale } from "@/lib/format";

/**
 * After a hold: what is held, until when, and the private page to come back to.
 * WhatsApp does not open by itself here, as it does after a plain enquiry: the
 * visitor would leave before keeping that link. Its button sends `details`, the whole form.
 */
export function HoldDone({ hold, what, details, officePhone, onAnother }: { hold: HoldResult; what: string; details: string; officePhone: string; onAnother: () => void }) {
  const t = useTranslations("Slots");
  const te = useTranslations("Enquiry");
  const tc = useTranslations("Common");
  const locale = useLocale() as AppLocale;
  const until = formatDate(locale, hold.until, { weekday: "short", month: "short", year: undefined, hour: "numeric", minute: "2-digit" });
  return (
    <div className="reveal-in rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid="hold-done">
      <h3 className="flex items-center gap-(--space-sm) font-heading text-2xl font-normal text-maroon">
        <SuccessCheck />
        <span className="min-w-0">{t("doneTitle")}</span>
      </h3>
      <p className="mt-3 text-lg">{t("doneBody", { what, until })}</p>
      <p className="mt-2">{t("doneNext")}</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link className="btn btn-primary" href={`/booking/${hold.token}`}>{t("openPage")}</Link>
        <a className="btn btn-outline" target="_blank" rel="noopener noreferrer" href={whatsappLink(`${t("waText", { what, until })}\n\n${details}`, officePhone)}>{tc("whatsapp")}</a>
        <button type="button" className="btn btn-quiet" onClick={onAnother}>{te("another")}</button>
      </div>
    </div>
  );
}
