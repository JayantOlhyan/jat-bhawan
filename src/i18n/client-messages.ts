/**
 * Message namespaces that only server components read. They are left out of
 * the messages handed to NextIntlClientProvider, which would otherwise embed
 * every string of the site (long legal pages included) in every page's HTML.
 *
 * Only list a namespace here if no "use client" file calls
 * useTranslations("<namespace>"); client-messages.test.ts checks this.
 * Anything not listed (a new namespace included) still reaches the browser.
 */
export const SERVER_ONLY_NAMESPACES: ReadonlySet<string> = new Set([
  "Meta", "Banner", "Footer", "Receipt", "About", "Contact", "Privacy", "Terms", "Refund",
  "NotFound", "Gallery", "Card", "Verify", "Invite", "Certificate", "News",
]);

/** The messages client components can use: all but the server-only namespaces. */
export function clientMessages<T extends Record<string, unknown>>(messages: T): Partial<T> {
  return Object.fromEntries(Object.entries(messages).filter(([ns]) => !SERVER_ONLY_NAMESPACES.has(ns))) as Partial<T>;
}
