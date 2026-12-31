import { getLocale, getTranslations } from "next-intl/server";
import NextLink from "next/link";
import { Link } from "@/i18n/navigation";
import { orBuildDefault } from "@/lib/build-fallback";
import { officeEmail, officePhone, officeWhatsApp } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { SEED_TRUST } from "@/lib/data/seed/static";
import { LineIcon } from "@/components/ui/LineIcon";
import { ContactPeople } from "./ContactPeople";
import { ContactValue } from "./ContactValue";
import { mapsUrl, pick, whatsappLink, type AppLocale } from "@/lib/format";
import { indianE164, real } from "@/lib/real";
import { QuickBar } from "./QuickBar";
import { SiteLogo } from "./SiteLogo";

/** The studio that built and maintains the site. */
const STUDIO_URL = "https://jayant-systems.online";

/** Maroon footer, ivory text: the Trust, its address and phone, the links, the policies, the credit. */
export async function Footer() {
  const locale = (await getLocale()) as AppLocale;
  const t = await getTranslations("Footer");
  const tn = await getTranslations("Nav");
  const tm = await getTranslations("Meta");
  const tc = await getTranslations("Common");
  // On every page: a database blip during the build falls back to the built-in details (placeholders show as "Coming soon").
  const trust = await orBuildDefault("trust settings (footer)", () => getServerRepos().trust.get(), SEED_TRUST);
  const links = ["donors", "hall", "rooms", "gallery", "news", "committee", "members", "about", "contact"] as const;
  const policies = ["privacy", "terms", "refund"] as const;
  const linkCls = "inline-flex min-h-11 min-w-11 items-center text-ivory no-underline hover:text-ivory hover:underline decoration-brass-light underline-offset-4";
  // Phone quick bar: the number saved in Admin → Settings, else the first contact person's (src/lib/contacts.ts).
  const tel = indianE164(officePhone(trust));
  const wa = indianE164(officeWhatsApp(trust)) ?? tel;
  const regNo = real(trust.regNo)?.trim();
  return (
    <>
      <footer className="no-print mt-(--section-gap) bg-maroon text-ivory">
        <div className="container-site grid gap-(--space-xl) pt-(--space-2xl) pb-(--space-xl) lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-(--gap-columns)">
          <address className="not-italic">
            <div className="flex items-center gap-(--space-sm)">
              <SiteLogo size={56} tone="ivory" />
              <div>
                <p className="font-heading text-[clamp(1.4rem,1.2vw+1rem,2rem)] leading-tight">{pick(locale, trust.nameHi, trust.nameEn)}</p>
                {regNo && <p className="mt-1 text-sm text-ivory/80">{t("regNo")}: <span className="tabular-nums">{regNo}</span></p>}
              </div>
            </div>
            <ul className="mt-(--space-lg) space-y-(--space-2xs) text-[1.02rem]">
              <li className="flex items-start gap-(--space-sm)">
                <LineIcon name="pin" className="mt-1 size-5 shrink-0 text-brass-light" />
                <span><span className="sr-only">{t("address")}: </span><ContactValue kind="text" value={pick(locale, trust.addressHi, trust.addressEn)} comingSoon={tc("comingSoon")} mutedClassName="text-ivory/75" /></span>
              </li>
              <li className="flex items-start gap-(--space-sm)">
                <LineIcon name="phone" className="mt-3 size-5 shrink-0 text-brass-light" />
                <div className="min-w-0">
                  <span className="sr-only">{t("phone")}: </span>
                  <ContactPeople className="space-y-(--space-2xs)" numberClassName="inline-flex min-h-11 items-center text-ivory" whoClassName="-mt-2 text-sm text-ivory/80" />
                </div>
              </li>
              <li className="flex items-center gap-(--space-sm)">
                <LineIcon name="mail" className="size-5 shrink-0 text-brass-light" />
                <span className="min-w-0"><span className="sr-only">{t("email")}: </span><ContactValue kind="email" value={officeEmail(trust.email)} comingSoon={tc("comingSoon")} linkClassName="inline-flex min-h-11 items-center text-ivory" mutedClassName="text-ivory/75" /></span>
              </li>
            </ul>
            <a href={mapsUrl(trust)} target="_blank" rel="noopener noreferrer" className={`${linkCls} mt-(--space-xs) font-semibold underline`}>
              {tc("openMaps")}
            </a>
          </address>
          <div className="grid gap-(--space-lg) grid-cols-2 gap-x-(--space-md) border-t border-ivory/25 pt-(--space-lg) lg:border-t-0 lg:border-l lg:pt-0 lg:pl-(--gap-columns)">
            <nav aria-label={t("quickLinks")}>
              <p className="text-sm font-semibold text-brass-light">{t("quickLinks")}</p>
              <ul className="mt-(--space-xs)">
                {links.map((k) => (
                  <li key={k}>
                    <Link href={`/${k}`} className={linkCls}>{tn(k)}</Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label={t("policies")}>
              <p className="text-sm font-semibold text-brass-light">{t("policies")}</p>
              <ul className="mt-(--space-xs)">
                {policies.map((k) => (
                  <li key={k}>
                    <Link href={`/${k}`} className={linkCls}>{tm(k)}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
        <div className="border-t border-ivory/25">
          <div className="container-site flex flex-col gap-x-(--space-lg) gap-y-(--space-2xs) py-(--space-sm) text-sm text-ivory/90 md:flex-row md:items-center md:justify-between">
            <span className="py-(--space-2xs)">{t("rights", { year: 2026 })}</span>
            <span className="flex flex-wrap items-center gap-x-(--space-md)">
              <span className="inline-flex items-center gap-1">
                {t("credit")}{" "}
                {/* The studio's name stays in Latin script in both languages. */}
                <a
                  href={STUDIO_URL}
                  target="_blank"
                  rel="noopener"
                  lang="en"
                  className={`${linkCls} font-semibold underline`}
                >
                  Jayant Systems
                </a>
              </span>
              <span aria-hidden="true" className="h-4 w-px bg-ivory/30" />
              {/* next/link, not the locale Link: /admin has no locale prefix. */}
              <NextLink href="/admin/login" prefetch={false} rel="nofollow" className={`${linkCls} text-ivory/75`}>
                {t("admin")}
              </NextLink>
            </span>
          </div>
        </div>
      </footer>
      {tel && <QuickBar tel={tel} whatsapp={wa ? whatsappLink("", wa.slice(3)) : undefined} />}
    </>
  );
}
