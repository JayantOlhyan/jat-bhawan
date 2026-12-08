import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { siteUrl } from "@/lib/notify";
import { renderPagePdf } from "@/lib/receipt-pdf";

export const maxDuration = 30;

/** The member card as a card-sized PDF, by its unguessable card code. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/card/[code]/pdf">) {
  const { code } = await ctx.params;
  const locale = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "hi";
  const card = await createSupabaseRepos().membership.card(code);
  if (!card) return NextResponse.json({ error: "No card" }, { status: 404 });
  const origin = process.env.NODE_ENV === "production" ? siteUrl() : request.nextUrl.origin;
  const pdf = await renderPagePdf(`${origin}/${locale}/card/${code}`, '[data-testid="member-card"]', { width: "86mm", height: "54mm" });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Member-card-${card.memberNo}.pdf"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
