import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { judgeFormGuard } from "@/lib/abuse/form-guard";
import { clientIp, publicRules, RATE_LIMITED, rateLimit } from "@/lib/abuse/rate-limit";
import { DUPLICATE_UTR, InputError } from "@/lib/data/repos";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { bookingPaymentSchema } from "@/lib/schemas";

/**
 * A customer reports the UTR of the advance they paid, from their private
 * booking page: { token, utr }. The booking and the amount come from the
 * token on the server. It is saved as pending; the office checks the bank
 * statement in Admin → Bookings.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    // Unlike the other forms, a suspected bot is told it failed: a real payer must never think a lost UTR arrived.
    if (judgeFormGuard({ website: body?.website, startedAt: body?.startedAt }) === "bot") {
      return NextResponse.json({ error: "Please try again", code: "guard" }, { status: 400 });
    }
    const { token, utr } = bookingPaymentSchema.parse(body);
    if (!(await rateLimit(publicRules("booking_pay", clientIp(request.headers)))).ok) {
      return NextResponse.json(RATE_LIMITED, { status: 429 });
    }
    await createSupabaseRepos().bookings.submitPayment(token, utr);
    revalidatePath("/admin", "layout");
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof InputError && e.message === DUPLICATE_UTR) return NextResponse.json({ error: DUPLICATE_UTR, code: "duplicate_utr" }, { status: 409 });
    // Already reported, already paid or closed: the page shows which when it reloads.
    if (e instanceof InputError) return NextResponse.json({ error: e.message, code: "state" }, { status: 409 });
    if (e instanceof ZodError || e instanceof SyntaxError) return NextResponse.json({ error: "Invalid input", code: "invalid" }, { status: 400 });
    console.error("booking payment failed:", e);
    return NextResponse.json({ error: "Could not save the UTR" }, { status: 500 });
  }
}
