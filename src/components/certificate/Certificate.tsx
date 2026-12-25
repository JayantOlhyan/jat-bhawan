import { getTranslations } from "next-intl/server";
import QRCode from "qrcode";
import { SiteLogo } from "@/components/site/SiteLogo";
import { TIER_ART } from "@/lib/brand";
import { certificateHonour, certificateState, certificateVerifyPath, certificateWho } from "@/lib/certificate";
import type { Donation, Tier, TrustSettings } from "@/lib/data/types";
import { formatDate, pick, type AppLocale } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { siteUrl } from "@/lib/site";

/**
 * One honour certificate (सम्मान पत्र), an A4 landscape sheet. Every size inside
 * is in cqw, a share of the sheet's own width, so a phone preview, the office
 * printer and the PDF show the same layout (.certificate in globals.css).
 *
 * The wording is in messages/*.json (Certificate.*), so the office can change it
 * in Admin → Website text. Plain <img>s, loaded at once: a lazy image off screen
 * would print blank.
 */
export async function Certificate({ donation: d, tiers, trust, locale }: { donation: Donation; tiers: Tier[]; trust: TrustSettings; locale: AppLocale }) {
  const t = await getTranslations({ locale, namespace: "Certificate" });
  const { amountPaise, tier } = certificateHonour(d, tiers);
  const art = tier ? TIER_ART[tier.id] : undefined;
  const receiptNo = d.receiptNo ?? "";
  const qr = await QRCode.toString(siteUrl() + certificateVerifyPath(locale, receiptNo), { type: "svg", margin: 0, color: { dark: "#1e1a17", light: "#ffffff" } });

  const { name, father, village } = certificateWho(d, locale);
  const place = [father && t("father", { name: father }), village && t("village", { name: village })].filter(Boolean).join("  ·  ");
  // Register entries can carry the father's name too ("… पुत्र …"): step the size down so they stay on two lines.
  const nameSize = name.length > 60 ? "text-[2.7cqw]" : name.length > 34 ? "text-[3.4cqw]" : "text-[5cqw]";

  return (
    <article lang={locale} data-testid="certificate" data-state={certificateState(d)} className="certificate">
      <div className="certificate-sheet">
        <SiteLogo size={600} className="certificate-mark" />
        {(certificateState(d) === "void" || !trust.receiptsLive) && (
          <p aria-hidden={certificateState(d) !== "void"} className="certificate-stamp display pointer-events-none inset-0 z-1 flex items-center justify-center -rotate-[20deg] text-[11cqw] text-maroon/20">
            {certificateState(d) === "void" ? t("void") : t("sample")}
          </p>
        )}

        <header className="flex flex-col items-center">
          <SiteLogo size={96} className="certificate-logo" />
          <p className="font-heading mt-[0.6cqw] text-[2.3cqw] leading-tight text-ink">{pick(locale, trust.nameHi, trust.nameEn)}</p>
          <p className="text-[1.15cqw] leading-snug text-ink-soft">{pick(locale, trust.addressHi, trust.addressEn)}</p>
          <h1 className="mt-[1.4cqw] max-w-none text-[5.4cqw] leading-[1.25]">{t("title")}</h1>
        </header>

        <div className="flex flex-col items-center">
          <p className="text-[1.75cqw] text-ink-soft">{t("presented")}</p>
          <p className={`font-heading mt-[0.4cqw] max-w-[74cqw] border-b border-brass px-[3cqw] pb-[0.5cqw] leading-[1.3] text-balance text-ink ${nameSize}`} data-testid="certificate-name">{name}</p>
          {place && <p className="mt-[0.7cqw] max-w-[74cqw] text-[1.6cqw] leading-snug text-ink-soft">{place}</p>}
          <p className="mt-[1.1cqw] max-w-[66cqw] text-[2.1cqw] leading-[1.6] text-balance" data-testid="certificate-body">
            {amountPaise === null ? t("bodyPrivate") : t("body", { amount: formatINR(amountPaise) })}
          </p>
        </div>

        <footer className="grid w-full grid-cols-[1fr_auto_1fr] items-end">
          <div className="flex items-end gap-[1.2cqw] text-left text-[1.15cqw] leading-[1.45] text-ink-soft">
            <div role="img" aria-label={t("verify")} className="w-[7.6cqw] shrink-0 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <div>
              <p>{t("receiptNo")}</p>
              <p className="font-semibold whitespace-nowrap text-ink tabular-nums">{receiptNo}</p>
              {/* Register entries have no date: the stored one is a stand-in. */}
              <p>{d.isLegacy ? t("register", { no: d.registerNo ?? "" }) : formatDate(locale, d.donatedAt)}</p>
              <p>{t("verify")}</p>
            </div>
          </div>
          <div className="flex flex-col items-center px-[2cqw]">
            {tier && art && "image" in art && (
              // eslint-disable-next-line @next/next/no-img-element -- must be loaded before printing
              <img src={art.image} alt="" width={400} height={400} className="size-[11cqw]" />
            )}
            {tier && <p className="font-heading mt-[0.3cqw] text-[1.9cqw] leading-tight text-maroon">{pick(locale, tier.nameHi, tier.nameEn)}</p>}
          </div>
          <div className="ml-auto w-[20cqw] text-center text-[1.3cqw] leading-[1.45]">
            <p className="border-t border-ink pt-[0.5cqw]">{trust.signatory || t("signature")}</p>
            {trust.signatory && <p className="text-ink-soft">{t("signature")}</p>}
          </div>
        </footer>
      </div>
    </article>
  );
}
