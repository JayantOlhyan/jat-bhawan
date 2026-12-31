import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { NewsPost } from "@/lib/data/types";
import { formatDay, type AppLocale } from "@/lib/format";
import { newsExcerpt, newsText } from "@/lib/news";

/** News and articles as cards: photo (when there is one), type and date, title, first words. */
export async function NewsCards({ posts, heading: Heading = "h2" }: { posts: NewsPost[]; heading?: "h2" | "h3" }) {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("News");
  return (
    <ul data-rise className="grid gap-(--space-lg) sm:grid-cols-2 lg:grid-cols-3" data-testid="news-list">
      {posts.map((n) => {
        const title = newsText(locale, n.titleHi, n.titleEn);
        const body = newsText(locale, n.bodyHi, n.bodyEn);
        return (
          <li key={n.id} data-lift className="clay overflow-hidden">
            <Link href={`/news/${n.slug}`} className="press flex h-full flex-col text-ink no-underline [--press-scale:0.98]">
              {n.cover && (
                // eslint-disable-next-line @next/next/no-img-element -- an uploaded photo, already shrunk in the admin
                <img src={n.cover} alt="" loading="lazy" className="aspect-[16/10] w-full bg-sand object-cover" />
              )}
              <span className="flex flex-1 flex-col p-(--space-md) pb-(--space-lg)">
                <span className="text-sm text-muted">
                  <span className="font-semibold text-maroon">{t(`kinds.${n.kind}`)}</span> · <time dateTime={n.date}>{formatDay(locale, n.date)}</time>
                </span>
                <Heading lang={title.lang} className="mt-(--space-2xs) font-body text-(length:--text-title) leading-snug font-semibold break-words text-ink">{title.text}</Heading>
                {body.text && <span lang={body.lang} className="mt-(--space-xs) block break-words text-ink-soft">{newsExcerpt(body.text)}</span>}
                <span className="mt-auto pt-(--space-sm) font-medium text-maroon">{t("read")} <span aria-hidden="true">→</span></span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
