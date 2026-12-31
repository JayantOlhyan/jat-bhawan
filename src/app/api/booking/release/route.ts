import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError } from "zod";
import { InputError } from "@/lib/data/repos";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { PAY_TOKEN_RE } from "@/lib/schemas";

/** A customer gives their held slot back, from their private booking page: { token }. */
export async function POST(request: NextRequest) {
  try {
    const { token } = z.object({ token: z.string().regex(PAY_TOKEN_RE) }).parse(await request.json());
    await createSupabaseRepos().bookings.releaseHold(token);
    revalidatePath("/admin", "layout");
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.message, code: "state" }, { status: 409 });
    if (e instanceof ZodError || e instanceof SyntaxError) return NextResponse.json({ error: "Invalid input", code: "invalid" }, { status: 400 });
    console.error("release hold failed:", e);
    return NextResponse.json({ error: "Could not release the hold" }, { status: 500 });
  }
}
