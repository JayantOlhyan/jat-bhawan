"use client";

import { useTranslations } from "next-intl";
import { SuccessCheck } from "./SuccessCheck";

/**
 * Shown once an enquiry is saved, while WhatsApp opens with the message for
 * the Treasurer. The button is for visitors whose browser did not open it, or
 * who came back without pressing Send.
 */
export function EnquirySent({ body, whatsappUrl, onAnother, testId }: { body: string; whatsappUrl: string; onAnother: () => void; testId: string }) {
  const t = useTranslations("Enquiry");
  return (
    <div className="reveal-in rounded-(--radius-card) border border-success bg-success-tint p-(--space-lg)" role="status" data-testid={testId}>
      <h3 className="flex items-center gap-(--space-sm) font-heading text-2xl font-normal text-maroon">
        <SuccessCheck />
        <span className="min-w-0">{t("thanksTitle")}</span>
      </h3>
      <p className="mt-3 text-lg">{body}</p>
      <p className="mt-3 text-lg font-medium">{t("waNext")}</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={whatsappUrl}>{t("waSend")}</a>
        <button type="button" className="btn btn-quiet" onClick={onAnother}>{t("another")}</button>
      </div>
    </div>
  );
}
