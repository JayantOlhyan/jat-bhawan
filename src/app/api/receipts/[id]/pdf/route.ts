import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { siteUrl } from "@/lib/notify";
import { renderReceiptPdf } from "@/lib/receipt-pdf";

export const maxDuration = 30;

/**
 * The receipt as a PDF, by its unguessable donation id (the same capability as
 * the receipt page link). WhatsApp downloads this when it delivers the message.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/receipts/[id]/pdf">) {
  const { id } = await ctx.params;
  const locale = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "hi";
  const d = await createSupabaseRepos().donations.getReceipt(id);
  if (!d || !d.receiptNo) return NextResponse.json({ error: "No receipt" }, { status: 404 });

  // Print the page from this same deployment (in dev, the local server).
  const origin = process.env.NODE_ENV === "production" ? siteUrl() : request.nextUrl.origin;
  const pdf = await renderReceiptPdf(origin, id, locale);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Receipt-${d.receiptNo.replace(/\//g, "-")}.pdf"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
