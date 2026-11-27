import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { RoomBooking } from "@/components/rooms/RoomBooking";
import { BrassRule } from "@/components/site/BrassRule";
import { PageHeader } from "@/components/site/PageHeader";
import { getRepos } from "@/lib/data";
import { rateFor } from "@/lib/data/pricing";
import { pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { formatINR } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/[locale]/rooms">) {
  const { locale } = await params;
  return pageMetadata(locale, "rooms", "/rooms");
}

export default async function RoomsPage({ params }: PageProps<"/[locale]/rooms">) {
  const { locale } = await params;
  const loc = locale as AppLocale;
  const t = await getTranslations("Rooms");
  const tb = await getTranslations("Booking");
  const repos = getRepos();
  const [rooms, rates, trust] = await Promise.all([repos.resources.listPublic("room"), repos.resources.ratesPublic(), repos.trust.get()]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} scene="hall" />
      <div className="container-site grid gap-(--space-2xl) pt-(--space-md) lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-(--space-xl)">
        <section aria-label={t("title")} className="min-w-0 space-y-(--space-lg)">
          {rooms.length === 0 && <p className="text-ink-soft">{t("none")}</p>}
          {rooms.map((r) => {
            const rate = rateFor(rates, r.id, "night", today);
            const facilities = pick(loc, r.facilitiesHi, r.facilitiesEn);
            return (
              <article key={r.id} className="card overflow-hidden">
                {r.photos[0] && (
                  <Image src={r.photos[0]} alt={pick(loc, r.nameHi, r.nameEn)} width={1200} height={800} sizes="(min-width: 1024px) 52vw, 100vw" className="aspect-[3/2] w-full object-cover" />
                )}
                <div className="p-(--space-md)">
                  <h2 className="text-[1.6rem]">{pick(loc, r.nameHi, r.nameEn)}</h2>
                  {rate && <p className="mt-1 text-lg font-semibold text-maroon">{formatINR(rate.amountPaise)} <span className="font-normal text-ink-soft">{tb("perNight")}</span></p>}
                  <p className="mt-1 text-ink-soft">
                    {r.capacity ? t("capacity", { count: r.capacity }) : null}{r.capacity ? " · " : ""}{t("available", { count: r.units })}
                  </p>
                  {pick(loc, r.descriptionHi, r.descriptionEn) && <p className="mt-2">{pick(loc, r.descriptionHi, r.descriptionEn)}</p>}
                  {facilities.length > 0 && (
                    <>
                      <h3 className="mt-3 text-lg">{t("facilities")}</h3>
                      <ul className="mt-1 flex flex-wrap gap-2">{facilities.map((f) => <li key={f} className="rounded-full bg-sand px-3 py-1">{f}</li>)}</ul>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
        <section aria-labelledby="room-form-title" className="min-w-0">
          <div className="card-raised p-(--space-md) sm:p-(--space-lg) lg:sticky lg:top-24">
            <h2 id="room-form-title" className="text-center text-[clamp(1.4rem,1vw+1.1rem,1.8rem)]">{t("formTitle")}</h2>
            <BrassRule className="mt-(--space-sm) mb-(--space-md)" />
            <RoomBooking rooms={rooms} officePhone={trust.phone} />
          </div>
        </section>
      </div>
    </>
  );
}
