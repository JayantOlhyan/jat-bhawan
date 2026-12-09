import { getTranslations } from "next-intl/server";
import { EnquireLink } from "@/components/hall/EnquireLink";
import { HallBooking } from "@/components/hall/HallBooking";
import { BrassRule } from "@/components/site/BrassRule";
import { PageHeader } from "@/components/site/PageHeader";
import { PhotoSlot } from "@/components/site/PhotoSlot";
import { PlaceholderText } from "@/components/ui/PlaceholderText";
import { PhotoGallery, type GalleryItem } from "@/components/site/PhotoGallery";
import { Link } from "@/i18n/navigation";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";
import { ROOMS_PREVIEW } from "@/lib/photos";
import { venueSchema } from "@/lib/schema";
import { JsonLd } from "@/components/site/JsonLd";

export async function generateMetadata({ params }: PageProps<"/[locale]/hall">) {
  const { locale } = await params;
  return pageMetadata(locale, "hall", "/hall");
}

/** Desktop: the hall's photo and particulars on the left, the calendar and enquiry on the right. Phones: stacked. */
export default async function HallPage({ params }: PageProps<"/[locale]/hall">) {
  const { locale } = await params;
  const t = await getTranslations("Hall");
  const tc = await getTranslations("Common");
  const tg = await getTranslations("Gallery");
  const repos = getServerRepos();
  const [trust, photos] = await Promise.all([repos.trust.get(), repos.photos.listPublic()]);
  const toItem = (p: (typeof photos)[number]): GalleryItem => {
    const caption = tg.has(`photos.${p.id}`) ? tg(`photos.${p.id}`) : "";
    return { id: p.id, src: p.src, width: p.width, height: p.height, focus: p.focus, alt: caption, caption };
  };
  // Admin → Photos: "Show on the hall page".
  const gallery = photos.filter((p) => p.onHallPage).map(toItem);
  // The guest rooms' own photos (a photo hidden in Admin → Photos drops out).
  const roomPhotos = ROOMS_PREVIEW.flatMap((id) => photos.filter((p) => p.id === id)).map(toItem);
  const roomFeatures = t.raw("rooms") as string[];
  const labels = { close: tc("close"), previous: tc("previous"), next: tc("next"), of: tc.raw("photoOf") as string };
  const details = [
    ["capacity", "capacityValue"],
    ["facilities", "facilitiesValue"],
    ["priority", "priorityValue"],
    ["freeUse", "freeUseValue"],
    ["rules", "rulesValue"],
    ["rate", "rateValue"],
  ] as const;
  const faq = Object.values(t.raw("faq") as Record<string, { q: string; a: string }>);
  return (
    <>
      <JsonLd data={venueSchema(trust, locale, locale === "hi" ? "जाट भवन हॉल, नजफगढ़" : "Jat Bhawan Hall, Najafgarh", t("lead"))} />
      <PageHeader path="/hall" title={t("title")} lead={t("lead")} scene="hall" />
      <div className="container-site grid gap-(--space-2xl) pt-(--space-md) lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-(--space-xl)">
        {/* Phones: the details come first and the photo follows them (order), so the page's
            largest paint is text, not a photo still loading; ≥ 768px: photo on top as before. */}
        <section aria-labelledby="details" className="flex min-w-0 flex-col md:block lg:order-1">
          <PhotoSlot slot="hall" alt={t("photoAlt")} label={t("photo")} jaali sizes="(min-width: 1320px) 660px, (min-width: 1024px) 52vw, 100vw" className="aspect-[4/3] w-full shadow-(--shadow-raised) max-md:order-1 max-md:mt-(--space-xl)" />
          <h2 id="details" className="md:mt-(--space-xl)">{t("detailsTitle")}</h2>
          <BrassRule align="start" className="mt-(--space-sm)" />
          <dl className="ledger-rows mt-(--space-md)">
            {details.map(([k, v]) => (
              <div key={k} className="grid gap-(--space-2xs) py-(--space-md) sm:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] sm:gap-(--space-lg)">
                <dt className="font-semibold text-maroon">{t(k)}</dt>
                <dd className="text-ink-soft">
                  <PlaceholderText text={t(v)} />
                  {k === "rate" && (
                    <EnquireLink className="btn btn-quiet mt-(--space-sm) flex w-fit">{t("rateEnquire")}</EnquireLink>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <PhotoGallery id="hall-gallery" title={t("galleryTitle")} items={gallery} labels={labels} className="max-md:order-2">
            <Link href="/gallery" className="mt-(--space-md) inline-flex min-h-11 items-center font-semibold">
              {t("seeAll", { count: photos.length })} <span aria-hidden="true" className="ms-1">→</span>
            </Link>
          </PhotoGallery>
        </section>
        <section aria-labelledby="avail" className="min-w-0 lg:order-2">
          <div className="card-raised p-(--space-md) max-[23rem]:px-(--space-xs) sm:p-(--space-lg)">
            <h2 id="avail" className="text-center text-[clamp(1.4rem,1vw+1.1rem,1.8rem)]">{t("calendarTitle")}</h2>
            <BrassRule className="mt-(--space-sm)" />
            <p className="mt-(--space-sm) mb-(--space-md) text-center text-ink-soft">{t("enquiryLead")}</p>
            <HallBooking officePhone={trust.whatsapp || trust.phone} />
          </div>
        </section>
      </div>
      {/* Guest rooms: what every room has, the enquiry button (rent on enquiry), the room photos. */}
      <section aria-labelledby="rooms" className="container-site pt-(--space-2xl)">
        <h2 id="rooms">{t("roomsTitle")}</h2>
        <BrassRule align="start" className="mt-(--space-sm)" />
        <p className="lead mt-(--space-sm)">{t("roomsLead")}</p>
        <div className="mt-(--space-lg) grid gap-(--space-xl) lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
          <div className="min-w-0">
            <ul className="ledger-rows card-raised px-(--space-lg)">
              {roomFeatures.map((f) => (
                <li key={f} className="flex items-baseline gap-(--space-sm) py-(--space-md) text-lg">
                  <span aria-hidden="true" className="size-2 shrink-0 translate-y-[-0.15em] rounded-full bg-brass" />
                  {f}
                </li>
              ))}
            </ul>
            <p className="mt-(--space-md) text-ink-soft">{t("roomsRate")}</p>
            <EnquireLink eventType="rooms" className="btn btn-primary mt-(--space-sm)">{t("roomsEnquire")}</EnquireLink>
          </div>
          <PhotoGallery id="rooms-gallery" title={t("roomsGalleryTitle")} headingLevel={3} items={roomPhotos} labels={labels} className="min-w-0 lg:mt-0" />
        </div>
      </section>
      {/* Plain, always-visible text (no accordion): each answer stands on its own, so search
          and AI tools can quote it. No FAQPage schema: Google retired FAQ rich results in 2026. */}
      <section aria-labelledby="faq" className="container-site pt-(--space-2xl)">
        <h2 id="faq">{t("faqTitle")}</h2>
        <BrassRule align="start" className="mt-(--space-sm)" />
        <div className="mt-(--space-md) grid gap-x-(--space-xl) md:grid-cols-2">
          {faq.map(({ q, a }) => (
            <div key={q} className="border-t border-line py-(--space-md)">
              <h3>{q}</h3>
              <p className="mt-(--space-xs) text-ink-soft"><PlaceholderText text={a} /></p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
