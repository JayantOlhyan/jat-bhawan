import { getLocale, getTranslations } from "next-intl/server";
import { ContactPeople } from "@/components/site/ContactPeople";
import { ContactValue } from "@/components/site/ContactValue";
import { PageHeader } from "@/components/site/PageHeader";
import { SectionSchema } from "@/components/site/SectionSchema";
import { officeEmail } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { mapsUrl, pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">) {
  const { locale } = await params;
  return pageMetadata(locale, "contact", "/contact");
}

export default async function ContactPage() {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("Contact");
  const tf = await getTranslations("Footer");
  const tc = await getTranslations("Common");
  const trust = await getServerRepos().trust.get();
  const soon = tc("comingSoon");
  const link = "text-maroon";
  const rows = [
    [tf("address"), <ContactValue key="a" kind="text" value={pick(locale, trust.addressHi, trust.addressEn)} comingSoon={soon} />],
    [tf("phone"), <ContactPeople key="p" className="space-y-(--space-sm)" numberClassName={link} whoClassName="text-base font-normal text-ink-soft" />],
    [tf("email"), <ContactValue key="e" kind="email" value={officeEmail(trust.email)} comingSoon={soon} linkClassName={link} />],
    [t("hours"), <ContactValue key="h" kind="text" value={t("hoursValue")} comingSoon={soon} />],
  ] as const;
  return (
    <>
      <SectionSchema section="contact" page="ContactPage" />
      <PageHeader path="/contact" title={t("title")} lead={t("lead")} scene="contact" />
      <div className="container-site pt-(--space-md)">
        <dl className="ledger-rows clay px-(--space-lg)">
          {rows.map(([k, v]) => (
            <div key={String(k)} className="grid gap-(--space-2xs) py-(--space-lg) md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] md:gap-(--gap-columns)">
              <dt className="font-medium text-ink-soft">{k}</dt>
              <dd className="text-[clamp(1.15rem,0.6vw+1rem,1.45rem)] font-semibold leading-snug break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <a href={mapsUrl(trust)} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-(--space-xl) text-lg">
          {tc("openMaps")}
        </a>
      </div>
    </>
  );
}
