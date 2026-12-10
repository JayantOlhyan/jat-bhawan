import Image from "next/image";
import { COMMITTEE_LEADERS } from "@/lib/committee";
import { coreCommitteeWithPhotos } from "@/lib/committee-photos";
import { getTranslations } from "next-intl/server";
import { DonorTicker } from "@/components/donors/DonorTicker";
import { Hero } from "@/components/home/Hero";
import { Avatar } from "@/components/people/Avatar";
import { BrassRule } from "@/components/site/BrassRule";
import { ContactValue } from "@/components/site/ContactValue";
import { PhotoSlot } from "@/components/site/PhotoSlot";
import { LineIcon } from "@/components/ui/LineIcon";
import { PlaceholderText } from "@/components/ui/PlaceholderText";
import { TierBadge } from "@/components/ui/TierBadge";
import { JsonLd } from "@/components/site/JsonLd";
import { Link } from "@/i18n/navigation";
import { brand, STORY_FOCUS } from "@/lib/brand";
import { getServerRepos } from "@/lib/data/server";
import { MAPS_URL, pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { organizationSchema, websiteSchema } from "@/lib/schema";
import { formatINR } from "@/lib/money";
import { sortTiers, tierRange } from "@/lib/tiers";
import { inScript } from "@/lib/translit";

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  return pageMetadata(locale, "home", "");
}

/** A home section: the brass rule above, then the content. */
function Section({ id, children, className = "" }: { id: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`container-site pt-(--section-gap) ${className}`}>
      <BrassRule className="mb-(--space-xl)" />
      {children}
    </section>
  );
}

function TierAmount({ range, below }: { range: ReturnType<typeof tierRange>; below: (amount: string) => string }) {
  if (range.kind === "any") return null;
  return <p className="figure text-balance text-ink-soft">{range.kind === "from" ? `${formatINR(range.paise)}+` : below(formatINR(range.paise))}</p>;
}

// The inauguration line in the hero changes after the day (IST); re-render hourly so it switches on time.
export const revalidate = 3600;

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as AppLocale;
  const t = await getTranslations("Home");
  const tc = await getTranslations("Common");
  const tf = await getTranslations("Footer");
  const tContact = await getTranslations("Contact");
  const repos = getServerRepos();
  const [latest, funds, tiers, trust] = await Promise.all([
    repos.donations.latestPublic(20),
    repos.funds.list(),
    repos.tiers.list(),
    repos.trust.get(),
  ]);
  const leaders = coreCommitteeWithPhotos().filter((c) => COMMITTEE_LEADERS.some((l) => l.id === c.id));
  const contactRows = [
    { icon: "pin", label: tf("address"), value: <ContactValue kind="text" value={pick(locale, trust.addressHi, trust.addressEn)} comingSoon={tc("comingSoon")} /> },
    { icon: "phone", label: tf("phone"), value: <ContactValue kind="phone" value={trust.phone} comingSoon={tc("comingSoon")} linkClassName="no-underline hover:underline" /> },
    { icon: "mail", label: tf("email"), value: <ContactValue kind="email" value={trust.email} comingSoon={tc("comingSoon")} linkClassName="no-underline hover:underline" /> },
    { icon: "clock", label: tContact("hours"), value: <ContactValue kind="text" value={tContact("hoursValue")} comingSoon={tc("comingSoon")} /> },
  ] as const;

  return (
    <>
      <JsonLd data={organizationSchema(trust, locale)} />
      <JsonLd data={websiteSchema(locale, pick(locale, trust.nameHi, trust.nameEn))} />
      <Hero />

      {/* Live donations under the brass rail. */}
      <div className="container-site pt-(--space-xl)">
        <DonorTicker initial={latest} funds={funds} />
      </div>

      {/* Donor tiers: medals, with the name and threshold below each. */}
      <Section id="tiers-title">
        <div className="text-center">
          <h2 id="tiers-title" className="mx-auto">{t("highlightsTitle")}</h2>
          <p className="lead mx-auto mt-(--space-xs)">{t("highlightsLead")}</p>
        </div>
        {/* Phones: 3 + 2, centred. From 768px (tablets, landscape phones): one row of five. */}
        <ul data-rise className="mx-auto mt-(--space-lg) flex max-w-[340px] flex-wrap items-start justify-center gap-x-(--space-sm) gap-y-(--space-lg) sm:max-w-[420px] sm:gap-x-(--space-md) md:max-w-none lg:gap-x-(--space-xl)">
          {sortTiers(tiers).map((tier) => (
            <li key={tier.id} data-lift className="flex w-[100px] flex-col items-center text-center sm:w-[120px] md:w-[128px] lg:w-[144px]">
              <TierBadge tierId={tier.id} maxSize={112} className="[--badge:76px] sm:[--badge:88px] md:[--badge:96px] lg:[--badge:112px]" />
              <h3 className="mt-(--space-xs) text-base leading-snug text-maroon lg:text-[1.1rem]">{pick(locale, tier.nameHi, tier.nameEn)}</h3>
              <TierAmount range={tierRange(tier, tiers)} below={(amount) => t("tierBelow", { amount })} />
            </li>
          ))}
        </ul>
        <p className="mt-(--space-md) text-center">
          <Link href="/donors" className="link-ink">{t("viewAllDonors")}</Link>
        </p>
      </Section>

      {/* History: text left, photo right. */}
      <Section id="story-title">
        <div className="grid items-center gap-(--space-xl) lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-(--space-3xl)">
          <div>
            <h2 id="story-title">{t("stageIdea")}</h2>
            <p className="mt-(--space-xs) font-medium text-muted">{t("historyTitle")}</p>
            <p className="mt-(--space-lg) max-w-[60ch] text-lg"><PlaceholderText text={t("historyBody")} /></p>
            <Link href="/about" className="link-ink mt-(--space-md)">{t("readMore")}</Link>
          </div>
          <PhotoSlot slot="story" alt={t("storyPhoto")} label={tc("photoHere")} jaali objectPosition={STORY_FOCUS} sizes="(min-width: 1320px) 500px, (min-width: 1024px) 40vw, 100vw" className="aspect-[4/3] w-full" />
        </div>
      </Section>

      {/* Committee: the three office-bearers. */}
      {leaders.length > 0 && (
      <Section id="committee-title">
        <h2 id="committee-title">{t("committeeTitle")}</h2>
        <ul data-rise className="mt-(--space-lg) grid gap-(--space-md) md:grid-cols-3">
          {leaders.map((c) => {
            const name = inScript(pick(locale, c.nameHi ?? c.name, c.name), locale);
            return (
              <li key={c.id} data-lift className="card-raised">
                <Link href={`/committee#${c.id}`} className="flex items-center gap-(--space-md) rounded-[inherit] p-(--space-md) text-ink no-underline">
                <Avatar name={name} photo={c.photo} fallback="portrait" />
                <span aria-hidden="true" className="h-14 w-px shrink-0 bg-line" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-maroon">{pick(locale, c.postHi, c.postEn)}</p>
                  <p className="text-lg font-semibold break-words">{name}</p>
                  {c.fatherName && <p className="text-sm text-ink-soft break-words">{tc("sonOf", { name: inScript(c.fatherName, locale) })}</p>}
                </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href="/committee" className="link-ink mt-(--space-sm)">{t("viewCommittee")}</Link>
      </Section>
      )}

      {/* Hall teaser. */}
      <Section id="hall-title">
        <div className="group card-raised flex flex-col items-start gap-(--space-md) p-(--space-lg) sm:flex-row sm:items-center sm:gap-(--space-lg)">
          <Image src={brand.hallIcon} alt="" width={1024} height={1024} sizes="(min-width: 640px) 112px, 96px" className="size-24 shrink-0 motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.03] group-has-[:focus-visible]:scale-[1.03] sm:size-28" />
          <span aria-hidden="true" className="hidden h-16 w-px shrink-0 bg-line sm:block" />
          <div className="min-w-0 flex-1">
            <h2 id="hall-title" className="text-[length:var(--text-title)] leading-snug">{t("stageHall")}</h2>
            <p className="mt-(--space-2xs) text-ink-soft">{t("stageHallLead")}</p>
          </div>
          <Link href="/hall" className="btn btn-primary shrink-0">{t("bookHall")}</Link>
        </div>
      </Section>

      {/* Map + contact. */}
      <Section id="visit-title">
        <h2 id="visit-title" className="sr-only">{t("visitTitle")}</h2>
        <div className="grid gap-(--space-xl) md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-center">
          <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="photo-slot group relative block aspect-[16/10] no-underline">
            <svg aria-hidden="true" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full text-ivory" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
              <path d="M-10 60 C60 50 110 90 180 70 S280 40 340 70M40 -10 C60 60 40 120 70 210M150 -10 C140 60 170 130 150 210M-10 150 C80 140 160 170 250 140 S310 130 340 150M230 -10 C240 50 220 120 260 210" />
              <path d="M-10 110 C50 100 120 120 200 105 S300 95 340 110" strokeWidth="2.5" />
            </svg>
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full text-maroon">
              <svg aria-hidden="true" viewBox="0 0 24 32" className="h-12 w-9 drop-shadow-[0_4px_4px_rgb(94_64_30/0.3)]"><path d="M12 31S1 18.6 1 11.5a11 11 0 0 1 22 0C23 18.6 12 31 12 31Z" fill="currentColor" /><circle cx="12" cy="11.5" r="4" fill="var(--color-ivory)" /></svg>
            </span>
            <span className="absolute inset-x-(--space-sm) bottom-(--space-sm) rounded-(--radius-pill) bg-ivory px-(--space-sm) py-(--space-2xs) text-center text-sm font-semibold text-maroon group-hover:underline">
              {tc("openMaps")}
            </span>
          </a>
          <ul className="space-y-(--space-md) md:border-l md:border-line md:pl-(--space-xl)">
            {contactRows.map((r) => (
              <li key={r.icon} className="flex gap-(--space-sm)">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon text-ivory">
                  <LineIcon name={r.icon} className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-muted">{r.label}</p>
                  <p className="text-lg">{r.value}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </>
  );
}
