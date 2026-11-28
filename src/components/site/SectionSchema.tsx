import { getLocale, getTranslations } from "next-intl/server";
import { breadcrumbSchema, webPageSchema } from "@/lib/schema";
import { JsonLd } from "./JsonLd";

type Section = "hall" | "gallery" | "about" | "contact" | "donate";

/** Structured data for a section page: its breadcrumb (Home → section), plus AboutPage/ContactPage where it fits. */
export async function SectionSchema({ section, page }: { section: Section; page?: "AboutPage" | "ContactPage" }) {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "Nav" });
  const path = `/${section}`;
  return (
    <>
      <JsonLd data={breadcrumbSchema(locale, t("home"), [{ name: t(section), path }])} />
      {page && <JsonLd data={webPageSchema(page, locale, path, t(section))} />}
    </>
  );
}
