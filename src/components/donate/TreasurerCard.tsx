"use client";

import { useLocale, useTranslations } from "next-intl";
import { spacedMobile } from "@/lib/contacts";
import type { OfficeContact } from "@/lib/data/types";
import { pick, whatsappLink, type AppLocale } from "@/lib/format";
import { formatINR, rupeesToPaise } from "@/lib/money";
import { MAX_ONLINE_DONATION_RUPEES } from "@/lib/schemas";

/** Above the online limit: the first contact person (the Treasurer, unless the office picks another), with a WhatsApp message that already says the amount. */
export function TreasurerCard({ amountRupees, contact }: { amountRupees: number; contact?: OfficeContact }) {
  const t = useTranslations("Donate");
  const locale = useLocale() as AppLocale;
  // No contact person set (or the name is not shown): the post, or just "the office".
  const name = contact ? [pick(locale, contact.nameHi || contact.name, contact.name), pick(locale, contact.postHi, contact.postEn)].filter(Boolean).join(", ") : t("theOffice");
  const amount = formatINR(rupeesToPaise(amountRupees));
  return (
    <div role="status" className="rounded-(--radius-card) border border-brass bg-sand p-4 md:p-6" data-testid="treasurer-card">
      <p className="font-heading text-xl text-maroon">{t("largeTitle", { limit: formatINR(rupeesToPaise(MAX_ONLINE_DONATION_RUPEES)) })}</p>
      <p className="mt-2">{t("largeBody", { name })}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={whatsappLink(t("largeWa", { amount }), contact?.phone)} data-testid="treasurer-whatsapp">
          {t("largeWaButton")}
        </a>
        {contact && <a className="btn btn-outline tabular-nums" href={`tel:+91${contact.phone}`}>{t("largeCall", { phone: spacedMobile(contact.phone) })}</a>}
      </div>
    </div>
  );
}
