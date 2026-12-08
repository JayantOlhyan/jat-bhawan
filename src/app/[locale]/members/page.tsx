import { getTranslations } from "next-intl/server";
import { MembersGrid } from "@/components/people/MembersGrid";
import { PageHeader } from "@/components/site/PageHeader";
import { Link } from "@/i18n/navigation";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/members">) {
  const { locale } = await params;
  return pageMetadata(locale, "members", "/members");
}

export default async function MembersPage() {
  const t = await getTranslations("Members");
  const tm = await getTranslations("Membership");
  const members = await getServerRepos().members.listPublic();
  return (
    <>
      <PageHeader path="/members" title={t("title")} lead={t("lead")} scene="members">
        <Link href="/membership" className="btn btn-primary mt-(--space-md)">{tm("membersLink")}</Link>
      </PageHeader>
      <div className="container-site pt-(--space-md)">
        <MembersGrid initial={members} />
      </div>
    </>
  );
}
