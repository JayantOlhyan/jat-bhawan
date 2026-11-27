import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/site/PageHeader";
import { pageMetadata } from "@/lib/meta";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  return pageMetadata(locale, "terms", "/terms");
}

export default async function TermsPage() {
  const t = await getTranslations("Terms");
  const body = Object.values(t.raw("body") as Record<string, string>);
  return (
    <>
      <PageHeader title={t("title")} />
      <article className="container-site pt-(--space-md) max-w-[52rem]">
        <p className="text-ink-soft">{t("updated")}</p>
        <ol className="mt-6 list-decimal space-y-4 pl-6 text-lg marker:font-medium marker:text-maroon">
          {body.map((p) => <li key={p}>{p}</li>)}
        </ol>
      </article>
    </>
  );
}
