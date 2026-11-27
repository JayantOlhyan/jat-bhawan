import { isLive, PUBLIC_BUCKET } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/server";
import { MemberCardPdf } from "@/lib/pdf/documents";
import { notFound, pdfRepos, pdfResponse, siteOrigin } from "@/lib/pdf/serve";

/** Member card by its 12-hex card code (the code is printed on the card itself). */
export async function GET(req: Request, ctx: RouteContext<"/api/pdf/member-card/[code]">) {
  const { code } = await ctx.params;
  if (!isLive || !/^[0-9a-f]{12}$/.test(code)) return notFound();
  const sb = serviceClient();
  const { data: row } = await sb.from("members").select("*").eq("card_code", code).eq("is_active", true).maybeSingle();
  if (!row) return notFound();
  const { repos } = await pdfRepos();
  const trust = await repos.trust.get();
  let photo: Buffer | null = null;
  if (row.photo_path) {
    const f = await sb.storage.from(PUBLIC_BUCKET).download(row.photo_path);
    if (f.data && /jpe?g|png/.test(f.data.type)) photo = Buffer.from(await f.data.arrayBuffer());
  }
  const m = {
    id: row.id, memberNo: row.member_no, name: row.name, nameHi: row.name_hi ?? undefined, fatherName: row.father_name, gotra: row.gotra, village: row.village,
    memberType: row.member_type, phonePublic: false, consentDisplay: row.consent_display, validTill: row.valid_till ?? undefined, cardCode: row.card_code,
  };
  return pdfResponse(MemberCardPdf({ m, trust, verifyUrl: `${siteOrigin(req)}/hi/verify/${code}`, photo }), `member-card-${row.member_no ?? code}.pdf`, { private: true });
}
