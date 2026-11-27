import { isLive } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/server";
import { ReceiptPdf } from "@/lib/pdf/documents";
import { notFound, pdfRepos, pdfResponse, siteOrigin } from "@/lib/pdf/serve";

/** Donation receipt. Public by unguessable id (link from the thank-you page / email); verified (or voided) donations only. */
export async function GET(req: Request, ctx: RouteContext<"/api/pdf/receipt/[id]">) {
  const { id } = await ctx.params;
  const { repos } = await pdfRepos();
  const d = await repos.donations.get(id);
  if (!d || (d.status !== "verified" && d.status !== "void")) return notFound();
  const [funds, trust] = await Promise.all([repos.funds.list(), repos.trust.get()]);
  // The trust's PAN is printed on 80G receipts (it's not shown elsewhere on the site).
  let pan = trust.pan;
  if (isLive && trust.has80g) pan = (await serviceClient().from("trust_settings").select("pan").eq("id", 1).single()).data?.pan ?? undefined;
  return pdfResponse(
    ReceiptPdf({ d, fund: funds.find((f) => f.id === d.fundId), trust: { ...trust, pan }, verifyUrl: `${siteOrigin(req)}/hi/receipt/${d.id}` }),
    `receipt-${d.receiptNo ?? d.id}.pdf`,
  );
}
