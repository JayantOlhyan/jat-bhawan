import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { revalidateDonations, revalidateSite } from "@/lib/data/cache";

/**
 * Re-renders every public page on its next visit, after data was changed
 * outside the admin (Supabase dashboard, a script, the e2e write tests).
 * POST with the header `x-revalidate-secret: $REVALIDATE_SECRET`. Without
 * REVALIDATE_SECRET set, this route does not exist (404).
 */
export async function POST(request: NextRequest) {
  const secret = Buffer.from(process.env.REVALIDATE_SECRET ?? "");
  const given = Buffer.from(request.headers.get("x-revalidate-secret") ?? "");
  const ok = secret.length >= 16 && given.length === secret.length && timingSafeEqual(given, secret);
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  revalidateDonations();
  revalidateSite();
  revalidatePath("/", "layout");
  return NextResponse.json({ revalidated: true });
}
