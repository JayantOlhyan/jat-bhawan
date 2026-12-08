import { getLocale, getTranslations } from "next-intl/server";
import { webPageSchema } from "@/lib/schema";
import { JsonLd } from "./JsonLd";

/** AboutPage / ContactPage structured data. (The breadcrumb comes with PageHeader's `path`.) */
export async function SectionSchema({ section, page }: { section: "about" | "contact"; page: "AboutPage" | "ContactPage" }) {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "Nav" });
  return <JsonLd data={webPageSchema(page, locale, `/${section}`, t(section))} />;
}
