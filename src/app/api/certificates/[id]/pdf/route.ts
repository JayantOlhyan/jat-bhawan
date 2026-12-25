import { NextResponse, type NextRequest } from "next/server";
import { certificateState } from "@/lib/certificate";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { siteUrl } from "@/lib/notify";
import { renderPagePdf } from "@/lib/receipt-pdf";

export const maxDuration = 30;

/** The honour certificate as an A4 landscape PDF, by its unguessable donation id. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/certificates/[id]/pdf">) {
  const { id } = await ctx.params;
  const locale = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "hi";
  const d = await createSupabaseRepos().donations.getReceipt(id);
  if (!d?.receiptNo || certificateState(d) === "none") return NextResponse.json({ error: "No certificate" }, { status: 404 });

  const origin = process.env.NODE_ENV === "production" ? siteUrl() : request.nextUrl.origin;
  // The page's own @page rule makes the sheet landscape.
  const pdf = await renderPagePdf(`${origin}/${locale}/certificate/${id}`, '[data-testid="certificate"]', { format: "A4" });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Certificate-${d.receiptNo.replace(/\//g, "-")}.pdf"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
