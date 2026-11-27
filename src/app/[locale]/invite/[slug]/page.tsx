import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BrassRule } from "@/components/site/BrassRule";
import { getRepos } from "@/lib/data";
import { formatDate, pick, whatsappLink, type AppLocale } from "@/lib/format";
import { OG_IMAGE, siteBase } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/invite/[slug]">) {
  const { locale, slug } = await params;
  const inv = await getRepos().content.invitationPublic(slug);
  if (!inv) return {};
  const title = pick(locale as AppLocale, inv.titleHi, inv.titleEn);
  return {
    metadataBase: siteBase(),
    title,
    description: pick(locale as AppLocale, inv.bodyHi, inv.bodyEn).slice(0, 160),
    robots: { index: false, follow: false },
    openGraph: { title, images: [inv.cover ? { url: inv.cover } : { ...OG_IMAGE }] },
  };
}

/** Public digital invitation: shareable on WhatsApp, bilingual, no personal data. */
export default async function InvitePage({ params }: PageProps<"/[locale]/invite/[slug]">) {
  const { locale, slug } = await params;
  const loc = locale as AppLocale;
  const inv = await getRepos().content.invitationPublic(slug);
  if (!inv) notFound();
  const t = await getTranslations("Invite");
  const title = pick(loc, inv.titleHi, inv.titleEn);
  const body = pick(loc, inv.bodyHi, inv.bodyEn);
  const venue = pick(loc, inv.venueHi, inv.venueEn);
  const url = `${siteBase().origin}/${locale}/invite/${inv.slug}`;
  return (
    <article className="container-site max-w-2xl py-(--space-xl) text-center">
      {inv.cover && <Image src={inv.cover} alt="" width={1200} height={800} priority sizes="(min-width: 768px) 672px, 100vw" className="mb-(--space-lg) w-full rounded-(--radius-card) object-cover shadow-(--shadow-raised)" />}
      <h1 className="text-[clamp(2rem,3vw+1rem,3rem)]">{title}</h1>
      <BrassRule className="mt-(--space-sm)" />
      {body && <div className="mt-(--space-lg) whitespace-pre-line text-left text-lg leading-relaxed">{body}</div>}
      <dl className="card mt-(--space-lg) grid gap-3 p-(--space-md) text-left sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-maroon">{t("when")}</dt>
        <dd>{formatDate(loc, inv.eventAt, { dateStyle: "full", timeStyle: "short" })}</dd>
        {venue && <><dt className="font-semibold text-maroon">{t("where")}</dt><dd>{venue}</dd></>}
      </dl>
      <div className="mt-(--space-lg) flex flex-col justify-center gap-3 sm:flex-row">
        {inv.mapUrl && <a className="btn btn-quiet" href={inv.mapUrl} target="_blank" rel="noopener noreferrer">{t("map")}</a>}
        <a className="btn btn-primary" href={whatsappLink(`${t("shareText", { title })}\n${url}`)} target="_blank" rel="noopener noreferrer">{t("share")}</a>
      </div>
    </article>
  );
}
