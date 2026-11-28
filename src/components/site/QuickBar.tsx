"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LineIcon } from "@/components/ui/LineIcon";

/**
 * Phones only: a bar fixed to the bottom with Call, WhatsApp and "check a date" (the hall
 * calendar), so a family looking for a venue can act from any page. The server renders it
 * only once the office phone is real. Hidden on the donate page (it has its own pay bar)
 * and on the hall page's "check a date" button (already there). A spacer in the flow keeps
 * the footer from sitting under it.
 */
export function QuickBar({ tel, whatsapp }: { tel: string; whatsapp?: string }) {
  const t = useTranslations("QuickBar");
  const pathname = usePathname();
  if (pathname.startsWith("/donate") || pathname.startsWith("/receipt")) return null;
  const onHall = pathname.startsWith("/hall");
  const item = "flex min-h-12 flex-1 items-center justify-center gap-(--space-2xs) font-semibold no-underline";
  return (
    <>
      <div aria-hidden="true" className="h-16 md:hidden" />
      <nav
        aria-label={t("label")}
        className="no-print fixed inset-x-0 bottom-0 z-(--z-sticky) flex gap-(--space-2xs) border-t border-line bg-ivory px-(--gutter) pt-(--space-2xs) pb-[max(var(--space-2xs),env(safe-area-inset-bottom))] md:hidden"
      >
        <a href={`tel:${tel}`} className={`${item} btn btn-outline`}>
          <LineIcon name="phone" className="size-5" /> {t("call")}
        </a>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener" className={`${item} btn btn-outline`}>
            <LineIcon name="chat" className="size-5" /> {t("whatsapp")}
          </a>
        )}
        {!onHall && (
          <Link href="/hall" className={`${item} btn btn-primary`}>
            {t("hall")}
          </Link>
        )}
      </nav>
    </>
  );
}
