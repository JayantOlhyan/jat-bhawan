import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { RoomBooking } from "@/components/rooms/RoomBooking";
import { BrassRule } from "@/components/site/BrassRule";
import { PageHeader } from "@/components/site/PageHeader";
import { PhotoGallery, type GalleryItem } from "@/components/site/PhotoGallery";
import { Link } from "@/i18n/navigation";
import { officeWhatsApp } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { pageMetadata } from "@/lib/meta";
import { ROOMS_PREVIEW } from "@/lib/photos";

export async function generateMetadata({ params }: PageProps<"/[locale]/rooms">) {
  const { locale } = await params;
  return pageMetadata(locale, "rooms", "/rooms");
}

/**
 * The guest rooms, on their own page (the halls are on /hall). Desktop: the
 * room photo, what every room has and the room photos on the left; the
 * calendar and the enquiry on the right. Phones: stacked, booking after the facts.
 */
export default async function RoomsPage() {
  const t = await getTranslations("Rooms");
  const tc = await getTranslations("Common");
  const tg = await getTranslations("Gallery");
  const repos = getServerRepos();
  const [trust, photos] = await Promise.all([repos.trust.get(), repos.photos.listPublic()]);
  const toItem = (p: (typeof photos)[number]): GalleryItem => {
    const caption = tg.has(`photos.${p.id}`) ? tg(`photos.${p.id}`) : "";
    return { id: p.id, src: p.src, width: p.width, height: p.height, focus: p.focus, alt: caption, caption };
  };
  // The rooms' own photos, in order (a photo hidden in Admin → Photos drops out). The first is the lead photo.
  const roomPhotos = ROOMS_PREVIEW.flatMap((id) => photos.filter((p) => p.id === id)).map(toItem);
  const [lead, ...rest] = roomPhotos;
  const labels = { close: tc("close"), previous: tc("previous"), next: tc("next"), of: tc.raw("photoOf") as string };
  const features = t.raw("features") as string[];
  const good = t.raw("good") as string[];

  return (
    <>
      <PageHeader path="/rooms" title={t("title")} lead={t("lead")} scene="hall" />
      <div className="container-site grid gap-(--space-2xl) pt-(--space-md) lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-(--space-xl)">
        <section aria-labelledby="features" className="min-w-0">
          {lead && (
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-(--radius-clay) bg-sand shadow-(--shadow-raised)">
              <Image src={lead.src} alt={lead.alt} fill priority sizes="(min-width: 1320px) 660px, (min-width: 1024px) 52vw, 100vw" className="object-cover" style={lead.focus ? { objectPosition: lead.focus } : undefined} />
            </div>
          )}
          <h2 id="features" className="mt-(--space-xl)">{t("featuresTitle")}</h2>
          <BrassRule align="start" className="mt-(--space-sm)" />
          <ul className="mt-(--space-md) grid gap-(--space-sm) sm:grid-cols-2">
            {features.map((f) => (
              <li key={f} className="clay flex items-center gap-(--space-sm) px-(--space-md) py-(--space-md) text-lg">
                <span aria-hidden="true" className="size-2 shrink-0 rotate-45 bg-brass" />
                {f}
              </li>
            ))}
          </ul>
          <p className="mt-(--space-md) text-lg text-ink-soft">{t("rate")}</p>

          <h3 className="mt-(--space-xl)">{t("goodTitle")}</h3>
          <ul className="ledger-rows mt-(--space-xs)">
            {good.map((g) => (
              <li key={g} className="py-(--space-sm) text-ink-soft">{g}</li>
            ))}
          </ul>

          <PhotoGallery id="rooms-gallery" title={t("galleryTitle")} items={rest} labels={labels} />
        </section>

        <section aria-labelledby="book" className="min-w-0">
          <div className="card-raised p-(--space-md) max-[23rem]:px-(--space-xs) sm:p-(--space-lg) lg:sticky lg:top-28">
            <h2 id="book" className="text-center text-[clamp(1.4rem,1vw+1.1rem,1.8rem)]">{t("bookingTitle")}</h2>
            <BrassRule className="mt-(--space-sm)" />
            <p className="mt-(--space-sm) mb-(--space-md) text-center text-ink-soft">{t("bookingLead")}</p>
            <RoomBooking officePhone={officeWhatsApp(trust)} />
          </div>
        </section>
      </div>

      {/* The halls are in the same building. */}
      <section aria-labelledby="hall-too" className="container-site pt-(--space-2xl)">
        <div className="clay clay-deep flex flex-col items-start gap-(--space-md) p-(--space-lg) sm:flex-row sm:items-center sm:justify-between md:p-(--space-xl)">
          <div>
            <h2 id="hall-too" className="text-[length:var(--text-title)] font-body font-semibold text-ink">{t("hallTitle")}</h2>
            <p className="mt-(--space-2xs) text-ink-soft">{t("hallBody")}</p>
          </div>
          <Link href="/hall" className="btn btn-primary shrink-0">{t("hallLink")}</Link>
        </div>
      </section>
    </>
  );
}
