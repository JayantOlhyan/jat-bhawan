import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BrassRule } from "@/components/site/BrassRule";
import { JsonLd } from "@/components/site/JsonLd";
import { Link } from "@/i18n/navigation";
import { getServerRepos } from "@/lib/data/server";
import { formatDay, whatsappLink, type AppLocale } from "@/lib/format";
import { OG_IMAGE, siteBase } from "@/lib/meta";
import { newsExcerpt, newsParagraphs, newsText } from "@/lib/news";
import { newsSchema } from "@/lib/schema";
import { pageRobots, siteUrl } from "@/lib/site";
import { inScript } from "@/lib/translit";

/** One read per request, shared by the metadata and the page. */
const newsPost = cache((slug: string) => getServerRepos().news.getPublic(slug));

export async function generateMetadata({ params }: PageProps<"/[locale]/news/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const loc = locale as AppLocale;
  const n = await newsPost(slug);
  const t = await getTranslations({ locale, namespace: "Meta" });
  if (!n) return { title: t("notFound"), robots: { index: false, follow: false } };
  const title = newsText(loc, n.titleHi, n.titleEn).text;
  const description = newsExcerpt(newsText(loc, n.bodyHi, n.bodyEn).text) || t("description");
  const image = n.cover?.startsWith("https://") ? { url: n.cover } : { ...OG_IMAGE, alt: t("siteName") };
  const url = `/${locale}/news/${slug}`;
  return {
    metadataBase: siteBase(),
    title: `${title} | ${t("siteName")}`,
    description,
    robots: pageRobots,
    openGraph: { type: "article", siteName: t("siteName"), title, description, url, images: [image], publishedTime: n.date },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    alternates: { canonical: url, languages: { hi: `/hi/news/${slug}`, en: `/en/news/${slug}`, "x-default": `/hi/news/${slug}` } },
  };
}

/** One news item or article (Admin → News). Unknown addresses and drafts are a 404. */
export default async function NewsPostPage({ params }: PageProps<"/[locale]/news/[slug]">) {
  const { locale, slug } = await params;
  const loc = locale as AppLocale;
  const n = await newsPost(slug);
  if (!n) notFound();
  const t = await getTranslations("News");
  const title = newsText(loc, n.titleHi, n.titleEn);
  const body = newsText(loc, n.bodyHi, n.bodyEn);
  return (
    <article data-testid="news-post" className="container-site max-w-3xl py-(--space-xl)">
      <JsonLd data={newsSchema(n, loc, title.text)} />
      <Link href="/news" className="inline-flex min-h-11 items-center font-semibold"><span aria-hidden="true" className="me-1">←</span> {t("all")}</Link>
      <p className="mt-(--space-sm) text-ink-soft">
        <span className="font-semibold text-maroon">{t(`kinds.${n.kind}`)}</span> · <time dateTime={n.date}>{formatDay(loc, n.date)}</time>
        {n.author && <> · {t("by", { name: inScript(n.author, loc) })}</>}
      </p>
      <h1 lang={title.lang} className="mt-(--space-2xs) break-words">{title.text}</h1>
      <BrassRule align="start" className="mt-(--space-sm)" />
      {n.cover && (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded photo of any shape, already shrunk in the admin
        <img src={n.cover} alt="" fetchPriority="high" className="mt-(--space-lg) max-h-[34rem] w-full rounded-(--radius-card) object-cover shadow-(--shadow-raised)" />
      )}
      {body.text && (
        <div lang={body.lang} className="mt-(--space-lg) space-y-(--space-md) text-lg leading-relaxed break-words">
          {newsParagraphs(body.text).map((parts, i) => (
            <p key={i} className="whitespace-pre-line">
              {parts.map((p, j) => (p.href ? <a key={j} href={p.href} target="_blank" rel="noopener noreferrer nofollow">{p.text}</a> : p.text))}
            </p>
          ))}
        </div>
      )}
      {n.images.length > 0 && (
        <ul className="mt-(--space-xl) grid gap-(--space-md) sm:grid-cols-2" aria-label={t("photos")}>
          {n.images.map((src, i) => (
            <li key={src}>
              <a href={src} target="_blank" rel="noopener noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                <img src={src} alt={t("photoOf", { n: i + 1, count: n.images.length })} loading="lazy" className="aspect-[4/3] w-full rounded-(--radius-card) bg-sand object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}
      <a className="btn btn-primary mt-(--space-xl)" href={whatsappLink(`${title.text}\n${siteUrl()}/${locale}/news/${n.slug}`)} target="_blank" rel="noopener noreferrer">{t("share")}</a>
    </article>
  );
}
