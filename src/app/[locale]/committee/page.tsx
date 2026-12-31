import { getTranslations } from "next-intl/server";
import { CommitteeList } from "@/components/people/CommitteeList";
import { PageHeader } from "@/components/site/PageHeader";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/committee">) {
  const { locale } = await params;
  return pageMetadata(locale, "committee", "/committee");
}

export default async function CommitteePage() {
  const t = await getTranslations("Committee");
  const list = await getServerRepos().committee.listPublic();
  return (
    <>
      <PageHeader path="/committee" title={t("title")} lead={t("lead")} scene="committee" />
      <div className="container-site pt-(--space-md)">
        <CommitteeList list={list} />
      </div>
    </>
  );
}
