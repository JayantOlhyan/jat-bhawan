import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Certificate } from "@/components/certificate/Certificate";
import { PrintButton } from "@/components/certificate/PrintButton";
import { certificateState } from "@/lib/certificate";
import { getServerRepos } from "@/lib/data/server";
import type { AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/certificate/[id]">) {
  const { locale, id } = await params;
  return pageMetadata(locale, "certificate", `/certificate/${id}`);
}

/**
 * The donor's honour certificate, by the same unguessable donation id as the
 * receipt. The public verify page never links here: receipt numbers can be
 * guessed, and this page names the donor whatever they chose for the wall.
 */
export default async function CertificatePage({ params }: PageProps<"/[locale]/certificate/[id]">) {
  const { locale, id } = await params;
  const loc = locale as AppLocale;
  const repos = getServerRepos();
  const [donation, tiers, trust, t] = await Promise.all([
    repos.donations.getReceipt(id), repos.tiers.list(), repos.trust.get(), getTranslations("Certificate"),
  ]);
  if (!donation || certificateState(donation) === "none") notFound();
  return (
    <div className="bg-sand py-(--space-xl) print:bg-transparent print:py-0">
      <div className="container-site print:max-w-none print:p-0">
        <div className="no-print mb-(--space-lg) flex flex-wrap items-center justify-center gap-(--space-sm)">
          <PrintButton label={t("print")} />
          <a href={`/api/certificates/${id}/pdf?lang=${loc}`} className="btn btn-outline">{t("download")}</a>
        </div>
        <Certificate donation={donation} tiers={tiers} trust={trust} locale={loc} />
      </div>
    </div>
  );
}
