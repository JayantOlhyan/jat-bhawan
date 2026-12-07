import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { breadcrumbSchema } from "@/lib/schema";
import { JsonLd } from "./JsonLd";

/**
 * "Home › <this page>" above an inner page's H1, and the matching BreadcrumbList
 * schema from the same two values, so what people see and what search engines
 * read can't drift apart.
 */
export function Breadcrumbs({ path, title, centered = false }: { path: string; title: string; centered?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("Nav");
  return (
    <>
      <JsonLd data={breadcrumbSchema(locale, t("home"), [{ name: title, path }])} />
      <nav aria-label={t("breadcrumb")} className="mb-(--space-sm)">
        <ol className={`flex flex-wrap items-center gap-x-(--space-2xs) text-sm text-ink-soft ${centered ? "justify-center" : ""}`}>
          <li>
            <Link href="/" className="inline-flex min-h-11 min-w-11 items-center font-medium text-maroon underline-offset-4 hover:underline">
              {t("home")}
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li aria-current="page" className="min-w-0">{title}</li>
        </ol>
      </nav>
    </>
  );
}
