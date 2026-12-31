import { getTranslations } from "next-intl/server";
import { NewsCards } from "@/components/news/NewsCards";
import { LiveDonations } from "@/components/donors/LiveDonations";
import { Hero } from "@/components/home/Hero";
import { Avatar } from "@/components/people/Avatar";
import { BrassRule } from "@/components/site/BrassRule";
import { ContactPeople } from "@/components/site/ContactPeople";
import { ContactValue } from "@/components/site/ContactValue";
import { JsonLd } from "@/components/site/JsonLd";
import { PhotoSlot } from "@/components/site/PhotoSlot";
import { FadeImage } from "@/components/ui/FadeImage";
import { LineIcon } from "@/components/ui/LineIcon";
import { Link } from "@/i18n/navigation";
import { STORY_FOCUS } from "@/lib/brand";
import { officeEmail } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import type { SitePhoto } from "@/lib/data/types";
import { mapsUrl, pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { organizationSchema, websiteSchema } from "@/lib/schema";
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

/** "What happens at the Bhawan": each card's photo (public/photos, listed in src/lib/photos.ts). */
const LIFE_PHOTOS = { weddings: "entrance", meetings: "elders", nation: "signboard", honour: "mural-close" } as const;
type LifeKey = keyof typeof LIFE_PHOTOS;

/** A photo filling a box of the caller's shape; nothing when the photo is hidden in Admin → Photos. */
function Photo({ photo, sizes, className = "" }: { photo?: SitePhoto; sizes: string; className?: string }) {
  if (!photo) return null;
  return (
    <div className={`relative overflow-hidden bg-sand ${className}`}>
      <FadeImage src={photo.src} alt="" fill sizes={sizes} className="object-cover" style={photo.focus ? { objectPosition: photo.focus } : undefined} />
    </div>
  );
}

/** One of the two booking cards: photo, title, what it offers, then the buttons. */
function SpaceCard({
  photo, title, points, primary, secondary,
}: {
  photo?: SitePhoto;
  title: string;
  points: string[];
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
}) {
  return (
    <article className="clay flex flex-col overflow-hidden">
      <Photo photo={photo} sizes="(min-width: 1320px) 600px, (min-width: 1024px) 48vw, 100vw" className="aspect-[16/9] rounded-t-(--radius-clay)" />
      <div className="flex flex-1 flex-col p-(--space-lg) md:p-(--space-xl)">
        <h3 className="font-heading text-[length:var(--text-section)] font-normal leading-tight text-maroon">{title}</h3>
        <ul className="mt-(--space-md) space-y-(--space-xs) text-lg">
          {points.map((p) => (
            <li key={p} className="flex items-baseline gap-(--space-sm)">
              <span aria-hidden="true" className="size-2 shrink-0 translate-y-[-0.15em] rotate-45 bg-brass" />
              {p}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap gap-(--space-sm) pt-(--space-lg)">
          <Link href={primary.href} className="btn btn-primary px-(--space-xl) text-lg max-sm:w-full">{primary.label}</Link>
          <Link href={secondary.href} className="btn btn-outline max-sm:w-full">{secondary.label}</Link>
        </div>
      </div>
    </article>
  );
}

function ContactRow({ icon, label, children }: { icon: "pin" | "phone" | "mail" | "clock"; label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-(--space-sm)">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon text-ivory">
        <LineIcon name={icon} className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-muted">{label}</p>
        <div className="text-lg">{children}</div>
      </div>
    </li>
  );
}

// The inauguration line in the hero changes after the day (IST); re-render hourly so it switches on time.
export const revalidate = 3600;

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as AppLocale;
  const t = await getTranslations("Home");
  const ta = await getTranslations("About");
  const tc = await getTranslations("Common");
  const tf = await getTranslations("Footer");
  const tr = await getTranslations("Rooms");
  const tContact = await getTranslations("Contact");
  const repos = getServerRepos();
  const [latest, topPage, trust, photos, committee, news] = await Promise.all([
    repos.donations.latestPublic(20),
    // Tier order, then amount: the largest donations first. Hidden amounts sort last and are dropped.
    repos.donations.listPublic({ sort: "tier", pageSize: 20 }),
    repos.trust.get(),
    repos.photos.listPublic(),
    repos.committee.listPublic(),
    repos.news.listPublic(3),
  ]);
  const top = topPage.items.filter((d) => d.amountPaise !== null);
  const photo = (id: string) => photos.find((p) => p.id === id);

  const timeline = t.raw("timeline") as { when: string; title: string; body: string }[];
  const facts = t.raw("facts") as { value: string; label: string }[];
  const life = t.raw("life") as Record<LifeKey, { title: string; body: string }>;
  const aims = ta.raw("mission") as string[];
  const leaders = committee.filter((c) => c.onHome);

  return (
    <>
      <JsonLd data={organizationSchema(trust, locale)} />
      <JsonLd data={websiteSchema(locale, pick(locale, trust.nameHi, trust.nameEn))} />
      <Hero />

      <LiveDonations initial={latest} top={top} serverNow={renderTime()} />

      {/* The story: how the Bhawan came to be, the twelve years, the numbers. */}
      <Section id="story-title">
        <div className="grid items-center gap-(--space-xl) lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-(--space-3xl)">
          <div>
            <p className="font-medium text-muted">{t("historyTitle")}</p>
            <h2 id="story-title" className="mt-(--space-2xs)">{t("stageIdea")}</h2>
            <p className="mt-(--space-lg) max-w-[60ch] text-lg">{t("historyBody")}</p>
            <p className="mt-(--space-md) max-w-[60ch] text-lg text-ink-soft">{t("storyMore")}</p>
          </div>
          <PhotoSlot slot="story" photo={photo("building-front-2")} alt={t("storyPhoto")} label={tc("photoHere")} jaali objectPosition={STORY_FOCUS} sizes="(min-width: 1320px) 500px, (min-width: 1024px) 40vw, 100vw" className="aspect-[4/3] w-full rounded-(--radius-clay)" />
        </div>

        <h3 className="mt-(--space-2xl) text-[length:var(--text-title)]">{t("timelineTitle")}</h3>
        {/* Phones: a line down the left with a dot per milestone. From 768px: a line across. */}
        <ol data-rise className="relative mt-(--space-lg) grid gap-(--space-lg) md:grid-cols-3 md:gap-(--space-xl)">
          <span aria-hidden="true" className="absolute top-2 bottom-2 left-[7px] w-px bg-line md:top-[7px] md:right-0 md:bottom-auto md:left-0 md:h-px md:w-auto" />
          {timeline.map((s) => (
            <li key={s.when} className="relative pl-(--space-xl) md:pt-(--space-xl) md:pl-0">
              <span aria-hidden="true" className="absolute top-1.5 left-0 size-[15px] rounded-full border-2 border-brass bg-ivory md:top-0" />
              <p className="figure text-maroon">{s.when}</p>
              <p className="mt-(--space-2xs) text-lg font-semibold">{s.title}</p>
              <p className="mt-(--space-2xs) max-w-[34ch] text-ink-soft">{s.body}</p>
            </li>
          ))}
        </ol>

        <ul data-rise aria-label={t("factsTitle")} className="mt-(--space-2xl) grid grid-cols-2 gap-(--space-md) lg:grid-cols-4 lg:gap-(--space-lg)">
          {facts.map((f) => (
            <li key={f.label} className="clay px-(--space-md) py-(--space-lg) text-center">
              <span className="block font-heading text-[clamp(2.2rem,2vw+1.6rem,3.2rem)] leading-none text-maroon tabular-nums">{f.value}</span>
              <span className="mt-(--space-xs) block text-ink-soft">{f.label}</span>
            </li>
          ))}
        </ul>
      </Section>

      {/* Life at the Bhawan: what it is used for, its aims, who runs it. */}
      <Section id="life-title">
        <h2 id="life-title">{t("lifeTitle")}</h2>
        <p className="lead mt-(--space-sm)">{t("lifeLead")}</p>
        <ul data-rise className="mt-(--space-xl) grid gap-(--space-lg) sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(LIFE_PHOTOS) as LifeKey[]).map((k) => (
            <li key={k} className="clay overflow-hidden">
              <Photo photo={photo(LIFE_PHOTOS[k])} sizes="(min-width: 1320px) 300px, (min-width: 1024px) 23vw, (min-width: 640px) 46vw, 100vw" className="aspect-[4/3] rounded-t-(--radius-clay)" />
              <div className="p-(--space-md) pb-(--space-lg)">
                <h3>{life[k].title}</h3>
                <p className="mt-(--space-xs) text-ink-soft">{life[k].body}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="clay clay-deep mt-(--space-xl) grid gap-(--space-lg) p-(--space-lg) md:p-(--space-xl) lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:items-end lg:gap-(--space-2xl)">
          <div>
            <h3>{ta("missionTitle")}</h3>
            <ul className="mt-(--space-md) grid gap-x-(--space-xl) gap-y-(--space-sm) text-lg md:grid-cols-2">
              {aims.map((a) => (
                <li key={a} className="flex items-baseline gap-(--space-sm)">
                  <span aria-hidden="true" className="size-2 shrink-0 translate-y-[-0.15em] rotate-45 bg-maroon" />
                  {a}
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:border-l lg:border-line lg:pl-(--space-xl)">
            <p className="text-lg">{t("trustLine")}</p>
            <Link href="/about" className="link-ink mt-(--space-xs)">{t("aboutMore")}</Link>
          </div>
        </div>
      </Section>

      {/* News: the three newest, once there are any. */}
      {news.length > 0 && (
        <Section id="news-title">
          <h2 id="news-title">{t("newsTitle")}</h2>
          <div className="mt-(--space-lg)"><NewsCards posts={news} heading="h3" /></div>
          <Link href="/news" className="link-ink mt-(--space-sm)">{t("newsAll")}</Link>
        </Section>
      )}

      {/* Committee: the people ticked "Home page" in Admin → Committee. */}
      {leaders.length > 0 && (
        <Section id="committee-title">
          <h2 id="committee-title">{t("committeeTitle")}</h2>
          <ul data-rise className="mt-(--space-lg) grid gap-(--space-lg) md:grid-cols-3">
            {leaders.map((c) => {
              const name = inScript(pick(locale, c.nameHi || c.name, c.name), locale);
              return (
                <li key={c.id} data-lift className="clay clay-deep">
                  <Link href={`/committee#${c.id}`} className="press flex items-center [--press-scale:0.98] gap-(--space-md) rounded-[inherit] p-(--space-md) text-ink no-underline md:flex-col md:gap-(--space-sm) md:px-(--space-lg) md:pt-(--space-xl) md:pb-(--space-lg) md:text-center">
                    <span className="clay-well flex shrink-0 rounded-full p-1.5">
                      <Avatar name={name || c.postEn} photo={c.photo} size="lg" fallback="portrait" />
                    </span>
                    <span className="min-w-0 md:flex md:flex-col md:items-center">
                      <span className="inline-block rounded-(--radius-pill) bg-maroon/[0.08] px-(--space-xs) py-px text-sm font-semibold text-maroon">{pick(locale, c.postHi, c.postEn)}</span>
                      {name && <span className="mt-1 block text-xl font-semibold break-words">{name}</span>}
                      {c.fatherName && <span className="block text-sm text-ink-soft break-words">{tc("sonOf", { name: inScript(c.fatherName, locale) })}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/committee" className="link-ink mt-(--space-sm)">{t("viewCommittee")}</Link>
        </Section>
      )}

      {/* Booking: the halls and the rooms, each with its own page. */}
      <Section id="spaces-title">
        <h2 id="spaces-title">{t("spacesTitle")}</h2>
        <p className="lead mt-(--space-sm)">{t("spacesLead")}</p>
        <div data-rise className="mt-(--space-xl) grid gap-(--space-lg) lg:grid-cols-2 lg:gap-(--space-xl)">
          <SpaceCard
            photo={photo("hall-wide")}
            title={t("hallsCardTitle")}
            points={t.raw("hallsPoints") as string[]}
            primary={{ href: "/hall", label: t("bookHall") }}
            secondary={{ href: "/hall#avail", label: t("seeDates") }}
          />
          <SpaceCard
            photo={photo("room-twin")}
            title={t("roomsCardTitle")}
            points={t.raw("roomsPoints") as string[]}
            primary={{ href: "/rooms", label: t("bookRoom") }}
            secondary={{ href: "/rooms#rooms-gallery", label: tr("galleryTitle") }}
          />
        </div>
        <p className="mt-(--space-md) text-ink-soft">{t("spacesNote")}</p>
      </Section>

      {/* Map + contact. */}
      <Section id="visit-title">
        <h2 id="visit-title" className="sr-only">{t("visitTitle")}</h2>
        <div className="grid gap-(--space-xl) md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-center">
          <a href={mapsUrl(trust)} target="_blank" rel="noopener noreferrer" className="photo-slot press group relative block aspect-[16/10] rounded-(--radius-clay) no-underline [--press-scale:0.98]">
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
            <ContactRow icon="pin" label={tf("address")}>
              <ContactValue kind="text" value={pick(locale, trust.addressHi, trust.addressEn)} comingSoon={tc("comingSoon")} />
            </ContactRow>
            <ContactRow icon="phone" label={tf("phone")}>
              <ContactPeople className="space-y-(--space-xs)" numberClassName="no-underline hover:underline" whoClassName="text-sm text-ink-soft" />
            </ContactRow>
            <ContactRow icon="mail" label={tf("email")}>
              <ContactValue kind="email" value={officeEmail(trust.email)} comingSoon={tc("comingSoon")} linkClassName="no-underline hover:underline" />
            </ContactRow>
            <ContactRow icon="clock" label={tContact("hours")}>{tContact("hoursValue")}</ContactRow>
          </ul>
        </div>
      </Section>
    </>
  );
}

/** When this page was rendered (it re-renders hourly): decides "live" or "top" for the donation strip's first paint. */
function renderTime() {
  return Date.now();
}
