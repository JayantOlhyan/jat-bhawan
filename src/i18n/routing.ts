import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["hi", "en"],
  defaultLocale: "hi",
  localePrefix: "always",
  // Hindi-first audience: "/" always opens Hindi, whatever the browser language.
  localeDetection: false,
  // No hreflang Link header: its x-default pointed at "/" (a redirect), while the
  // page <head> and the sitemap already give the hreflang set with x-default = /hi.
  alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];
