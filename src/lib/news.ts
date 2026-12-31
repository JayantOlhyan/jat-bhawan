import { z } from "zod";
import { isInviteSlug } from "./invitations";

/**
 * News and articles, written by the office in Admin → News. One language is
 * enough: a page in the other language shows the text there is. These rules
 * match the checks in 0023_news_and_people.sql.
 */

export const NEWS_KINDS = ["news", "article"] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export const MAX_NEWS_PHOTOS = 20;

const photoUrl = z.string().trim().max(500).regex(/^https?:\/\/\S+$/, "photo");

export const newsInputSchema = z
  .object({
    /** Empty: made from the English title, or the date. */
    slug: z.string().trim().refine((s) => s === "" || isInviteSlug(s), "slug"),
    kind: z.enum(NEWS_KINDS),
    titleHi: z.string().trim().max(200),
    titleEn: z.string().trim().max(200),
    bodyHi: z.string().trim().max(20_000),
    bodyEn: z.string().trim().max(20_000),
    author: z.string().trim().max(80),
    showAuthor: z.boolean(),
    cover: z.union([z.literal(""), photoUrl]).optional().transform((v) => v || undefined),
    images: z.array(photoUrl).max(MAX_NEWS_PHOTOS),
    date: z.iso.date("date"),
    isPublished: z.boolean(),
  })
  .refine((v) => v.titleHi || v.titleEn, { path: ["title"], message: "title" });

export type NewsInput = z.input<typeof newsInputSchema>;

/** The text for one language, or the other one when it was left empty. `lang` is the language of what is returned. */
export function newsText(locale: "hi" | "en", hi: string, en: string): { text: string; lang: "hi" | "en" } {
  const other = locale === "hi" ? "en" : "hi";
  const own = locale === "hi" ? hi : en;
  return own.trim() ? { text: own, lang: locale } : { text: locale === "hi" ? en : hi, lang: other };
}

/** Plain text split into paragraphs (blank lines), each a list of text and link parts. */
export function newsParagraphs(body: string): { text: string; href?: string }[][] {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) =>
      p
        // A full stop, comma or bracket right after an address is not part of it.
        .split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]।])/)
        .filter(Boolean)
        .map((s) => (/^https?:\/\//.test(s) ? { text: s, href: s } : { text: s })),
    );
}

/** The first words of a post, for lists and search results. */
export function newsExcerpt(body: string, max = 160): string {
  const flat = body.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2))}…`;
}
