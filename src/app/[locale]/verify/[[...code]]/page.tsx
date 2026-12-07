import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { PageHeader } from "@/components/site/PageHeader";
import { Link } from "@/i18n/navigation";
import { clientIp, rateLimit, verifyRules } from "@/lib/abuse/rate-limit";
import { getServerRepos } from "@/lib/data/server";
import type { MemberCard, ReceiptCheck } from "@/lib/data/types";
import { formatDate, formatDay, pick, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { formatINR } from "@/lib/money";
import { storedOrScript } from "@/lib/translit";

export async function generateMetadata({ params }: PageProps<"/[locale]/verify/[[...code]]">) {
  const { locale } = await params;
  return pageMetadata(locale, "verify", "/verify");
}

const RECEIPT_RE = /^[A-Z0-9-]{2,12}\/\d{4}-\d{2}\/\d{1,6}$|^LIST-\d{1,6}$/i;
const CARD_RE = /^[0-9a-f]{12,32}$/i;

type Result =
  | { kind: "receipt"; receipt: ReceiptCheck }
  | { kind: "card"; card: MemberCard; code: string }
  | { kind: "none" }
  | { kind: "limited" };

/**
 * Is this receipt or member card genuine? /verify?code=… or /verify/<code>
 * (a receipt number's slashes arrive as path segments). Shows only what the
 * donor wall or the member's own card already shows. Certificate codes join
 * here once certificates exist (docs/ports/K4-honour-certificate.md).
 */
export default async function VerifyPage({ params, searchParams }: PageProps<"/[locale]/verify/[[...code]]">) {
  const { locale, code: parts } = await params;
  const loc = locale as AppLocale;
  const sp = await searchParams;
  const t = await getTranslations("Verify");
  const tc = await getTranslations("Common");
  const td = await getTranslations("Donors");
  const tcard = await getTranslations("Card");
  const raw = (parts?.length ? parts.map(decodeURIComponent).join("/") : typeof sp.code === "string" ? sp.code : "").trim().slice(0, 40);

  let result: Result | null = null;
  if (raw) {
    if (!(await rateLimit(verifyRules(clientIp(await headers())))).ok) result = { kind: "limited" };
    else if (RECEIPT_RE.test(raw)) {
      const receipt = await getServerRepos().donations.checkReceipt(raw);
      result = receipt ? { kind: "receipt", receipt } : { kind: "none" };
    } else if (CARD_RE.test(raw)) {
      const code = raw.toLowerCase();
      const card = await getServerRepos().membership.card(code);
      result = card ? { kind: "card", card, code } : { kind: "none" };
    } else result = { kind: "none" };
  }
  const funds = result?.kind === "receipt" ? await getServerRepos().funds.listAll() : [];

  return (
    <>
      <PageHeader path="/verify" title={t("title")} lead={t("lead")} />
      <div className="container-site max-w-xl pt-(--space-md)">
        <form method="get" action={`/${locale}/verify`} className="flex flex-wrap items-end gap-(--space-sm)" role="search">
          <div className="min-w-0 flex-1 basis-60">
            <label htmlFor="code" className="field-label">{t("code")}</label>
            <input id="code" name="code" className="field tracking-wide" defaultValue={raw} placeholder={t("placeholder")} autoComplete="off" autoCapitalize="characters" maxLength={40} required />
          </div>
          <button type="submit" className="btn btn-primary">{t("check")}</button>
        </form>

        {result?.kind === "limited" && <p role="alert" data-testid="verify-limited" className="mt-(--space-md) rounded-(--radius-card) border border-warn bg-warn-tint p-(--space-sm)">{tc("rateLimited")}</p>}
        {result?.kind === "none" && (
          <p role="alert" data-testid="verify-none" className="mt-(--space-md) rounded-(--radius-card) border border-error bg-error-tint p-(--space-sm) text-error">{t("notFound")}</p>
        )}

        {result?.kind === "receipt" && (() => {
          const r = result.receipt;
          const ok = r.status === "verified";
          const fund = funds.find((f) => f.id === r.fundId);
          return (
            <section data-testid="verify-receipt" data-status={r.status} className={`mt-(--space-md) rounded-(--radius-card) border p-(--space-md) ${ok ? "border-success bg-success-tint" : "border-error bg-error-tint"}`}>
              <h2 className={`font-sans text-xl font-semibold ${ok ? "text-success" : "text-error"}`}>{ok ? t("validReceipt") : t("voidReceipt")}</h2>
              <dl className="mt-(--space-sm) grid grid-cols-[auto_1fr] gap-x-(--space-md) gap-y-(--space-2xs)">
                <dt className="font-medium">{t("receiptNo")}</dt><dd className="tabular-nums">{r.receiptNo}</dd>
                <dt className="font-medium">{t("date")}</dt><dd>{r.legacy ? td("oldRegister") : formatDate(loc, r.donatedAt)}</dd>
                {fund && <><dt className="font-medium">{t("fund")}</dt><dd>{pick(loc, fund.nameHi, fund.nameEn)}</dd></>}
                <dt className="font-medium">{t("name")}</dt><dd className="break-words">{r.donorName ? storedOrScript(r.donorName, r.donorNameEn, loc) : tc("anonymous")}</dd>
                <dt className="font-medium">{t("amount")}</dt><dd>{r.amountPaise === null ? tc("amountHidden") : formatINR(r.amountPaise)}</dd>
              </dl>
            </section>
          );
        })()}

        {result?.kind === "card" && (
          <section data-testid="verify-card" data-active={result.card.active} className={`mt-(--space-md) rounded-(--radius-card) border p-(--space-md) ${result.card.active ? "border-success bg-success-tint" : "border-warn bg-warn-tint"}`}>
            <h2 className={`font-sans text-xl font-semibold ${result.card.active ? "text-success" : "text-warn"}`}>{result.card.active ? t("validCard") : t("expiredCard")}</h2>
            <dl className="mt-(--space-sm) grid grid-cols-[auto_1fr] gap-x-(--space-md) gap-y-(--space-2xs)">
              <dt className="font-medium">{t("name")}</dt><dd className="break-words">{pick(loc, result.card.nameHi || result.card.name, result.card.name)}</dd>
              <dt className="font-medium">{tcard("no")}</dt><dd className="tabular-nums">{result.card.memberNo}</dd>
              <dt className="font-medium">{tcard("validTill")}</dt><dd>{result.card.validTill ? formatDay(loc, result.card.validTill) : tcard("lifetime")}</dd>
            </dl>
            <Link href={`/card/${result.code}`} className="btn btn-quiet mt-(--space-sm)">{t("viewCard")}</Link>
          </section>
        )}
      </div>
    </>
  );
}
