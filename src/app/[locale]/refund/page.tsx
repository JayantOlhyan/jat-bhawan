import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/site/PageHeader";
import { PolicySections } from "@/components/site/PolicySections";
import { officeEmail } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/refund">) {
  const { locale } = await params;
  return pageMetadata(locale, "refund", "/refund");
}

export default async function RefundPage() {
  const t = await getTranslations("Refund");
  const trust = await getServerRepos().trust.get();
  return (
    <>
      <PageHeader path="/refund" title={t("title")} />
      <PolicySections
        updated={t("updated")}
        intro={t("intro")}
        sections={t.raw("sections") as { title: string; points: string[] }[]}
        email={officeEmail(trust.email)}
      />
    </>
  );
}
