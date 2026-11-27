import { isLive } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/server";
import { CertificatePdf } from "@/lib/pdf/documents";
import { notFound, pdfRepos, pdfResponse, siteOrigin } from "@/lib/pdf/serve";

/** सम्मान पत्र for a verified donation. Public by unguessable donation id. */
export async function GET(req: Request, ctx: RouteContext<"/api/pdf/certificate/[id]">) {
  const { id } = await ctx.params;
  const { repos } = await pdfRepos();
  const d = await repos.donations.get(id);
  if (!d || d.status !== "verified") return notFound();
  let code = "";
  if (isLive) {
    const { data } = await serviceClient().from("donations").select("certificate_code").eq("id", id).single();
    code = data?.certificate_code ?? "";
  }
  const trust = await repos.trust.get();
  return pdfResponse(CertificatePdf({ d, trust, verifyUrl: code ? `${siteOrigin(req)}/hi/verify/${code}` : `${siteOrigin(req)}/hi/receipt/${d.id}` }), `samman-patra-${d.receiptNo ?? d.id}.pdf`);
}
