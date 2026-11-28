import type { MetadataRoute } from "next";
import { PUBLIC_PATHS, siteUrl } from "@/lib/site";

/**
 * Every public page in Hindi and English, each listing its other-language twin (hreflang).
 * No lastmod, changefreq or priority: Google ignores the last two, and a lastmod stamped
 * with the build time on every URL teaches it to ignore lastmod too.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PUBLIC_PATHS.flatMap((p) =>
    (["hi", "en"] as const).map((loc) => ({
      url: `${base}/${loc}${p}`,
      alternates: { languages: { hi: `${base}/hi${p}`, en: `${base}/en${p}`, "x-default": `${base}/hi${p}` } },
    })),
  );
}
