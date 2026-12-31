import "server-only";
import type { NewsPost, TrustSettings } from "./data/types";
import { mapsUrl } from "./format";
import { indianE164, real } from "./real";
import { siteUrl } from "./site";
import { officeEmail, officePhone } from "./contacts";

/** The postal parts that are known for certain; the street line is added once it is real. */
function address(trust: TrustSettings, locale: string) {
  const street = real(locale === "hi" ? trust.addressHi : trust.addressEn);
  return {
    "@type": "PostalAddress",
    ...(street ? { streetAddress: street } : {}),
    addressLocality: "Najafgarh",
    addressRegion: "Delhi",
    postalCode: "110043",
    addressCountry: "IN",
  };
}

/** Phone and email: the ones saved in Admin → Settings, else the first contact person's and the built-in email (src/lib/contacts.ts). */
function contact(trust: TrustSettings) {
  const telephone = indianE164(officePhone(trust));
  const email = officeEmail(trust.email);
  return { ...(telephone ? { telephone } : {}), ...(email ? { email } : {}) };
}

/**
 * The Trust (home page): a non-profit, so NGO as well as Organization. The other-language
 * name and "Jat Samaj Najafgarh" (the domain's name) are alternate names, so searches for
 * either resolve to this one entity.
 */
export function organizationSchema(trust: TrustSettings, locale: string) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": ["NGO", "Organization"],
    "@id": `${base}/#organization`,
    name: locale === "hi" ? trust.nameHi : trust.nameEn,
    alternateName: [locale === "hi" ? trust.nameEn : trust.nameHi, "Jat Samaj Najafgarh", "जाट समाज नजफगढ़"],
    url: `${base}/${locale}`,
    logo: `${base}/icons/icon-512.png`,
    image: `${base}/brand/og.png`,
    address: address(trust, locale),
    ...contact(trust),
    areaServed: { "@type": "Place", name: "Najafgarh, New Delhi" },
  };
}

/** WebSite with a search action into the donor wall's name search. */
export function websiteSchema(locale: string, name: string) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${base}/#website`,
    name,
    url: `${base}/${locale}`,
    inLanguage: ["hi-IN", "en-IN"],
    publisher: { "@id": `${base}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${base}/${locale}/donors?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * The hall (hall page): an event venue that is also a local business, so it can be matched
 * to its map listing, run by the Trust. Capacity, hours, geo and price are added here once
 * the office confirms them (they are placeholders today, and schema never carries those).
 */
export function venueSchema(trust: TrustSettings, locale: string, name: string, description: string) {
  const base = siteUrl();
  const url = `${base}/${locale}/hall`;
  return {
    "@context": "https://schema.org",
    "@type": ["EventVenue", "LocalBusiness"],
    "@id": `${base}/#hall`,
    name,
    description,
    url,
    image: [`${base}/photos/building-front-2.webp`],
    address: address(trust, locale),
    ...contact(trust),
    hasMap: mapsUrl(trust),
    areaServed: [
      { "@type": "Place", name: "Najafgarh, New Delhi" },
      { "@type": "AdministrativeArea", name: "South West Delhi" },
    ],
    parentOrganization: { "@id": `${base}/#organization` },
  };
}

/** Breadcrumb trail from the home page to a section page. */
export function breadcrumbSchema(locale: string, homeName: string, crumbs: { name: string; path: string }[]) {
  const base = siteUrl();
  const items = [{ name: homeName, path: "" }, ...crumbs];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${base}/${locale}${c.path}`,
    })),
  };
}

/** The About or Contact page, both about the Trust. */
export function webPageSchema(type: "AboutPage" | "ContactPage", locale: string, path: string, name: string) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": type,
    url: `${base}/${locale}${path}`,
    name,
    inLanguage: locale === "hi" ? "hi-IN" : "en-IN",
    isPartOf: { "@id": `${base}/#website` },
    about: { "@id": `${base}/#organization` },
  };
}

/** A news item or article, published by the Trust. */
export function newsSchema(n: NewsPost, locale: string, headline: string) {
  const base = siteUrl();
  const images = [n.cover, ...n.images].filter((s): s is string => !!s?.startsWith("https://"));
  return {
    "@context": "https://schema.org",
    "@type": n.kind === "news" ? "NewsArticle" : "Article",
    headline: headline.slice(0, 110),
    datePublished: n.date,
    dateModified: n.updatedAt,
    mainEntityOfPage: `${base}/${locale}/news/${n.slug}`,
    ...(images.length ? { image: images } : {}),
    author: n.author ? { "@type": "Person", name: n.author } : { "@id": `${base}/#organization` },
    publisher: { "@id": `${base}/#organization` },
  };
}
