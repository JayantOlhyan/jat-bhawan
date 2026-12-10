import { getTranslations } from "next-intl/server";
import { CommitteeList } from "@/components/people/CommitteeList";
import { PageHeader } from "@/components/site/PageHeader";
import { coreCommitteeWithPhotos } from "@/lib/committee-photos";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/committee">) {
  const { locale } = await params;
  return pageMetadata(locale, "committee", "/committee");
}

export default async function CommitteePage() {
  const t = await getTranslations("Committee");
  return (
    <>
      <PageHeader path="/committee" title={t("title")} lead={t("lead")} scene="committee" />
      <div className="container-site pt-(--space-md)">
        <CommitteeList list={coreCommitteeWithPhotos()} />
      </div>
    </>
  );
}
