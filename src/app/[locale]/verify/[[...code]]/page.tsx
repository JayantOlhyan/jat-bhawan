import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/site/PageHeader";
import { getRepos } from "@/lib/data";
import { formatDate, type AppLocale } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/verify/[[...code]]">) {
  const { locale } = await params;
  return { ...(await pageMetadata(locale, "verify", "/verify")), robots: { index: false, follow: false } };
}

/** QR target for certificates (/verify/<code>) and member cards. Also a small lookup form. */
export default async function VerifyPage({ params, searchParams }: PageProps<"/[locale]/verify/[[...code]]">) {
  const { locale, code: parts } = await params;
  const sp = await searchParams;
  const t = await getTranslations("Verify");
  const raw = (parts?.[0] ?? (typeof sp.code === "string" ? sp.code : "")).trim().toLowerCase();
  const result = raw ? await getRepos().verify.lookup(raw) : null;

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      <div className="container-site max-w-xl pt-(--space-md)">
        <form method="get" action={`/${locale}/verify`} className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="code" className="field-label">{t("code")}</label>
            <input id="code" name="code" className="field tracking-wider" defaultValue={raw} inputMode="text" autoComplete="off" maxLength={12} />
          </div>
          <button type="submit" className="btn btn-primary">{t("check")}</button>
        </form>
        {raw && !result && <p role="alert" className="mt-(--space-md) rounded-(--radius-card) border border-error bg-error-tint p-3 text-error">{t("notFound")}</p>}
        {result && (
          <div role="status" className="mt-(--space-md) rounded-(--radius-card) border border-success bg-success-tint p-(--space-md)" data-testid="verify-ok">
            <p className="text-xl font-semibold text-success">✓ {t("valid")} — {t(result.kind)}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="font-semibold">{t("ref")}</dt><dd>{result.ref}</dd>
              <dt className="font-semibold">{t("name")}</dt><dd>{result.name ?? t("anonymous")}</dd>
              <dt className="font-semibold">{t("date")}</dt><dd>{formatDate(locale as AppLocale, result.at)}</dd>
            </dl>
          </div>
        )}
      </div>
    </>
  );
}
