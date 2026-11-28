import { getTranslations } from "next-intl/server";
import { DonateForm } from "@/components/donate/DonateForm";
import { PageHeader } from "@/components/site/PageHeader";
import { SectionSchema } from "@/components/site/SectionSchema";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/donate">) {
  const { locale } = await params;
  return pageMetadata(locale, "donate", "/donate");
}

export default async function DonatePage({ searchParams }: PageProps<"/[locale]/donate">) {
  const amount = Number((await searchParams).amount);
  const t = await getTranslations("Donate");
  const repos = getServerRepos();
  const [funds, trust] = await Promise.all([repos.funds.list(), repos.trust.get()]);
  return (
    <>
      <SectionSchema section="donate" />
      <PageHeader title={t("title")} lead={t("lead")} icon="diya" centered />
      <div className="container-site pt-(--space-md)">
        <DonateForm funds={funds} trust={trust} initialUpiManual={!!trust.upiManual} initialAmount={Number.isInteger(amount) && amount >= 1 ? amount : undefined} />
      </div>
    </>
  );
}
