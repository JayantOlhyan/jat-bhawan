import { getTranslations } from "next-intl/server";
import { MembershipForm } from "@/components/membership/MembershipForm";
import { BrassRule } from "@/components/site/BrassRule";
import { PageHeader } from "@/components/site/PageHeader";
import { getRepos } from "@/lib/data";
import { pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { formatINR } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/[locale]/membership">) {
  const { locale } = await params;
  return pageMetadata(locale, "membership", "/membership");
}

export default async function MembershipPage({ params }: PageProps<"/[locale]/membership">) {
  const { locale } = await params;
  const loc = locale as AppLocale;
  const t = await getTranslations("Membership");
  const plans = await getRepos().membership.plansPublic();

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} scene="members" />
      <div className="container-site grid gap-(--space-2xl) pt-(--space-md) lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-(--space-xl)">
        <section aria-labelledby="plans" className="min-w-0">
          <h2 id="plans">{t("plans")}</h2>
          <BrassRule align="start" className="mt-(--space-sm)" />
          {plans.length === 0 ? <p className="mt-(--space-md) text-ink-soft">{t("none")}</p> : (
            <ul className="mt-(--space-md) space-y-3">
              {plans.map((p) => (
                <li key={p.id} className="card p-(--space-md)">
                  <h3 className="text-[1.4rem]">{pick(loc, p.nameHi, p.nameEn)}</h3>
                  <p className="mt-1 text-lg">
                    <span className="font-semibold text-maroon">{formatINR(p.feePaise)}</span>
                    <span className="text-ink-soft"> · {p.validityMonths === null ? t("lifetime") : t("months", { count: p.validityMonths })}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="apply" className="min-w-0">
          <div className="card-raised p-(--space-md) sm:p-(--space-lg)">
            <h2 id="apply" className="text-center text-[clamp(1.4rem,1vw+1.1rem,1.8rem)]">{t("formTitle")}</h2>
            <BrassRule className="mt-(--space-sm) mb-(--space-md)" />
            <MembershipForm plans={plans} />
          </div>
        </section>
      </div>
    </>
  );
}
