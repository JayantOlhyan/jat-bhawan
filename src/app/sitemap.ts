import type { MetadataRoute } from "next";
import { orBuildDefault } from "@/lib/build-fallback";
import { getServerRepos } from "@/lib/data/server";
import { PUBLIC_PATHS, siteUrl } from "@/lib/site";

// New posts are added within the hour.
export const revalidate = 3600;

/**
 * Every public page and published news post in Hindi and English, each listing its other-language twin (hreflang).
 * No lastmod, changefreq or priority: Google ignores the last two, and a lastmod stamped
 * with the build time on every URL teaches it to ignore lastmod too.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const posts = await orBuildDefault("news (sitemap)", () => getServerRepos().news.listPublic(), []);
  return [...PUBLIC_PATHS, ...posts.map((n) => `/news/${n.slug}`)].flatMap((p) =>
    (["hi", "en"] as const).map((loc) => ({
      url: `${base}/${loc}${p}`,
      alternates: { languages: { hi: `${base}/hi${p}`, en: `${base}/en${p}`, "x-default": `${base}/hi${p}` } },
    })),
  );
}
