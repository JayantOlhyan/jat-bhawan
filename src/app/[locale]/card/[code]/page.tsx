import { SiteLogo } from "@/components/site/SiteLogo";
import QRCode from "qrcode";
import { getTranslations } from "next-intl/server";
import { getServerRepos } from "@/lib/data/server";
import { formatDay, pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { siteUrl } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/card/[code]">) {
  const { locale, code } = await params;
  return pageMetadata(locale, "card", `/card/${code}`);
}

/**
 * The member card, by its unguessable card code. The same page is what the
 * QR on the card opens, so scanning it verifies the card. Printable; the
 * PDF (/api/card/[code]/pdf) is this page printed at card size.
 */
export default async function CardPage({ params }: PageProps<"/[locale]/card/[code]">) {
  const { locale, code } = await params;
  const loc = locale as AppLocale;
  const t = await getTranslations("Card");
  const repos = getServerRepos();
  const [card, trust] = await Promise.all([repos.membership.card(code), repos.trust.get()]);

  if (!card) {
    return (
      <div className="container-site py-(--space-2xl)">
        <p role="alert" className="card mx-auto max-w-md p-(--space-lg) text-center text-lg">{t("notFound")}</p>
      </div>
    );
  }

  const url = `${siteUrl()}/${locale}/card/${code}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#1f1a17", light: "#ffffff" } });
  const name = pick(loc, card.nameHi || card.name, card.name);

  return (
    <div className="bg-sand py-(--space-2xl) print:bg-surface print:py-0">
      <style>{"@page { size: 86mm 54mm; margin: 0 } @media print { :is(header, footer, nav, [data-quickbar]):not([data-testid=\"member-card\"] *) { display: none !important } }"}</style>
      <div className="container-site flex flex-col items-center gap-(--space-md)">
        <article
          data-testid="member-card"
          className="relative grid aspect-[86/54] w-full max-w-[34rem] grid-cols-[auto_1fr_auto] grid-rows-[auto_1fr_auto] gap-x-4 gap-y-2 overflow-hidden rounded-xl border-2 border-maroon bg-ivory p-4 text-ink shadow-lg print:max-w-none print:w-[86mm] print:rounded-none print:border-0 print:p-[3mm] print:text-[7pt] print:shadow-none"
        >
          <header className="col-span-3 flex items-center justify-between gap-2 border-b border-brass pb-1">
            <span className="flex min-w-0 items-center gap-2">
              <SiteLogo size={28} className="print:!size-[6mm]" />
              <span className="font-heading text-maroon text-[clamp(0.95rem,2.6vw,1.25rem)] print:text-[9pt]">{pick(loc, trust.nameHi, trust.nameEn)}</span>
            </span>
            <span className="text-[0.8rem] uppercase tracking-wide text-ink-soft print:text-[6pt]">{t("title")}</span>
          </header>
          <div className="row-span-1 h-full w-[5.5rem] overflow-hidden rounded border border-line bg-sand print:w-[18mm]">
            {card.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- printed by headless Chromium; plain img is reliable
              <img src={card.photo} alt="" className="size-full object-cover" />
            ) : null}
          </div>
          <dl className="min-w-0 space-y-0.5 text-[clamp(0.75rem,2vw,0.95rem)] leading-snug print:text-[7pt]">
            <dt className="sr-only">{t("title")}</dt>
            <dd className="truncate font-semibold text-[1.1em]">{name}</dd>
            <dd className="truncate"><span className="text-ink-soft">{t("father")}: </span>{card.fatherName}</dd>
            <dd className="truncate"><span className="text-ink-soft">{t("village")}: </span>{card.village}{card.gotra ? ` · ${card.gotra}` : ""}</dd>
            <dd><span className="text-ink-soft">{t("type")}: </span>{t(`types.${card.memberType}`)}</dd>
            <dd>
              <span className="text-ink-soft">{t("validTill")}: </span>
              {card.validTill ? formatDay(loc, card.validTill) : t("lifetime")}
              {!card.active && <b className="ml-1 text-error">({t("expired")})</b>}
            </dd>
          </dl>
          <div className="flex w-[5rem] flex-col items-center gap-1 print:w-[16mm]">
            <div role="img" aria-label={t("verify")} className="w-full [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <span className="text-center text-[0.6rem] leading-tight text-ink-soft print:text-[4.5pt]">{t("verify")}</span>
          </div>
          <footer className="col-span-3 flex items-center justify-between border-t border-brass pt-1 text-[clamp(0.8rem,2vw,1rem)] print:text-[7pt]">
            <span className="text-ink-soft">{t("no")}</span>
            <b className="tabular-nums tracking-wide text-maroon">{card.memberNo}</b>
          </footer>
        </article>
        <a href={`/api/card/${code}/pdf?lang=${locale}`} className="btn btn-outline print:hidden">{t("download")}</a>
      </div>
    </div>
  );
}
