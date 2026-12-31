import { getTranslations } from "next-intl/server";
import { NewsCards } from "@/components/news/NewsCards";
import { PageHeader } from "@/components/site/PageHeader";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/news">) {
  const { locale } = await params;
  return pageMetadata(locale, "news", "/news");
}

/** Everything published in Admin → News, newest first. */
export default async function NewsPage() {
  const t = await getTranslations("News");
  const posts = await getServerRepos().news.listPublic();
  return (
    <>
      <PageHeader path="/news" title={t("title")} lead={t("lead")} />
      <div className="container-site pt-(--space-md)">
        {posts.length ? <NewsCards posts={posts} /> : <p className="card p-(--space-xl) text-center text-lg text-ink-soft" data-testid="news-empty">{t("none")}</p>}
      </div>
    </>
  );
}
