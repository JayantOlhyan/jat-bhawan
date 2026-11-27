import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";

/** The donor closed the checkout without paying: the attempt is marked failed (never public). */
export async function POST(request: NextRequest) {
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const repos = createSupabaseRepos();
  const d = await repos.donations.get(parsed.data.id);
  if (d?.source === "online" && d.status === "created") await repos.donations.markFailed(d.id);
  return NextResponse.json({ ok: true });
}
