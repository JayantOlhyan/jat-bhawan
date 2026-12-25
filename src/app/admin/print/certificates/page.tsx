import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Certificate } from "@/components/certificate/Certificate";
import { PrintButton } from "@/components/certificate/PrintButton";
import { getAdminSession } from "@/lib/admin-auth";
import { byPrintOrder, certificateState, PRINT_BATCH } from "@/lib/certificate";
import type { AdminDonationFilter } from "@/lib/data/repos";
import { getServerRepos } from "@/lib/data/server";
import type { DonationSource } from "@/lib/data/types";

export const metadata: Metadata = { title: "Print certificates" };

const SOURCES: DonationSource[] = ["online", "cash", "cheque", "upi_manual", "legacy"];

/**
 * Many certificates in one print job, for donors who collect theirs at the
 * office: one A4 landscape sheet each, for the donations matching the filters
 * of Admin → Donations (search, source, fund, fy). It sits outside the panel's
 * layout, so nothing but the sheets prints, and does the panel's sign-in check itself.
 */
export default async function PrintCertificatesPage({ searchParams }: PageProps<"/admin/print/certificates">) {
  const session = await getAdminSession();
  if (session.state === "anonymous") redirect("/admin/login");
  if (session.state === "needs_mfa") redirect("/admin/mfa");

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" && sp[k] ? sp[k] : undefined);
  const locale = one("lang") === "en" ? "en" : "hi";
  const source = SOURCES.find((s) => s === one("source"));
  const filter: AdminDonationFilter = { status: "verified", search: one("search"), source, fundId: one("fundId"), fy: one("fy") };

  const repos = getServerRepos();
  const [rows, tiers, trust] = await Promise.all([repos.donations.list(filter), repos.tiers.list(), repos.trust.get()]);
  const all = rows.filter((d) => certificateState(d) === "ok").sort(byPrintOrder);
  const pages = Math.max(1, Math.ceil(all.length / PRINT_BATCH));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(one("page"))) || 1));
  const batch = all.slice((page - 1) * PRINT_BATCH, page * PRINT_BATCH);
  const href = (patch: Record<string, string>) => {
    const q = { search: filter.search, source, fundId: filter.fundId, fy: filter.fy, lang: locale, page: String(page), ...patch };
    return `/admin/print/certificates?${new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1]))}`;
  };

  return (
    <main className="container-site max-w-5xl py-6 print:max-w-none print:p-0">
      <div className="no-print mb-6 space-y-3">
        <h1 className="text-[2rem]">Print certificates</h1>
        <p>
          {all.length} certificates{pages > 1 && `, in batches of ${PRINT_BATCH}. This is batch ${page} of ${pages}`}. Load A4 paper and choose landscape if the printer asks.
        </p>
        {!trust.receiptsLive && (
          <p role="status" className="rounded-md border border-warn bg-warn-tint p-3 text-warn">Every sheet carries the sample mark until receipts are switched on in Settings.</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {batch.length > 0 && <PrintButton label={`Print ${batch.length} certificates`} />}
          {(["hi", "en"] as const).map((l) => (
            <Link key={l} href={href({ lang: l })} aria-current={l === locale ? "true" : undefined} className={`btn ${l === locale ? "btn-outline" : "btn-quiet"}`}>{l === "hi" ? "Hindi" : "English"}</Link>
          ))}
          {page > 1 && <Link href={href({ page: String(page - 1) })} className="btn btn-quiet">Previous batch</Link>}
          {page < pages && <Link href={href({ page: String(page + 1) })} className="btn btn-quiet">Next batch</Link>}
          <Link href="/admin/donations" className="btn btn-quiet">Back to donations</Link>
        </div>
      </div>
      <div className="space-y-6 print:space-y-0">
        {batch.map((d) => <Certificate key={d.id} donation={d} tiers={tiers} trust={trust} locale={locale} />)}
      </div>
    </main>
  );
}
