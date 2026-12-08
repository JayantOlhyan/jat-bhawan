import { SiteLogo } from "@/components/site/SiteLogo";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BrassRule } from "@/components/site/BrassRule";
import { getServerRepos } from "@/lib/data/server";
import { formatDate, pick, whatsappLink, type AppLocale } from "@/lib/format";
import { OG_IMAGE, siteBase } from "@/lib/meta";
import { siteUrl } from "@/lib/site";

/** One read per request, shared by the metadata and the page. */
const invitation = cache((slug: string) => getServerRepos().invitations.getPublic(slug));

export async function generateMetadata({ params }: PageProps<"/[locale]/invite/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const loc = locale as AppLocale;
  const inv = await invitation(slug);
  const t = await getTranslations({ locale, namespace: "Meta" });
  if (!inv) return { title: t("notFound"), robots: { index: false, follow: false } };
  const title = pick(loc, inv.titleHi, inv.titleEn);
  const body = pick(loc, inv.bodyHi, inv.bodyEn);
  const image = inv.cover?.startsWith("https://") ? { url: inv.cover } : { ...OG_IMAGE, alt: t("siteName") };
  return {
    metadataBase: siteBase(),
    title: `${title} | ${t("siteName")}`,
    description: (body || t("description")).slice(0, 160),
    // Invitations are shared by link, never listed in search.
    robots: { index: false, follow: false, nocache: true },
    openGraph: { type: "website", title, url: `/${locale}/invite/${slug}`, images: [image] },
    twitter: { card: "summary_large_image", title, images: [image] },
    alternates: { canonical: `/${locale}/invite/${slug}`, languages: { hi: `/hi/invite/${slug}`, en: `/en/invite/${slug}` } },
  };
}

/**
 * A digital invitation, written by the office in both languages
 * (Admin → Invitations). Unknown or unpublished slugs are a 404.
 */
export default async function InvitePage({ params }: PageProps<"/[locale]/invite/[slug]">) {
  const { locale, slug } = await params;
  const loc = locale as AppLocale;
  const inv = await invitation(slug);
  if (!inv) notFound();
  const t = await getTranslations("Invite");
  const title = pick(loc, inv.titleHi, inv.titleEn);
  const body = pick(loc, inv.bodyHi, inv.bodyEn);
  const venue = pick(loc, inv.venueHi, inv.venueEn);
  const url = `${siteUrl()}/${locale}/invite/${inv.slug}`;
  return (
    <article data-testid="invitation" className="container-site max-w-2xl py-(--space-xl) text-center">
      {inv.cover && (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded photo of any size; next/image needs it known ahead
        <img src={inv.cover} alt="" className="mb-(--space-lg) max-h-[28rem] w-full rounded-(--radius-card) object-cover shadow-(--shadow-raised)" />
      )}
      <SiteLogo size={72} className="mx-auto mb-(--space-sm)" />
      <h1 className="text-[clamp(2rem,3vw+1rem,3rem)]">{title}</h1>
      <BrassRule className="mt-(--space-sm)" />
      {body && <div className="mt-(--space-lg) whitespace-pre-line text-left text-lg leading-relaxed">{body}</div>}
      <dl className="card mt-(--space-lg) grid gap-x-4 gap-y-3 p-(--space-md) text-left sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-maroon">{t("when")}</dt>
        <dd>
          <time dateTime={inv.eventAt}>{formatDate(loc, inv.eventAt, { weekday: "long", hour: "numeric", minute: "2-digit" })}</time>
        </dd>
        {venue && (
          <>
            <dt className="font-semibold text-maroon">{t("where")}</dt>
            <dd className="whitespace-pre-line">{venue}</dd>
          </>
        )}
      </dl>
      <div className="mt-(--space-lg) flex flex-col justify-center gap-3 sm:flex-row">
        {inv.mapUrl && (
          <a className="btn btn-outline" href={inv.mapUrl} target="_blank" rel="noopener noreferrer">{t("map")}</a>
        )}
        <a className="btn btn-primary" href={whatsappLink(`${title}\n${url}`)} target="_blank" rel="noopener noreferrer">{t("share")}</a>
      </div>
    </article>
  );
}
