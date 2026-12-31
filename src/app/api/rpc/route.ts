import { revalidatePath } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { revalidateDonations, revalidateSite } from "@/lib/data/cache";
import { BookingConflictError, InputError } from "@/lib/data/repos";
import { judgeFormGuard } from "@/lib/abuse/form-guard";
import { clientIp, publicRules, RATE_LIMITED, rateLimit } from "@/lib/abuse/rate-limit";
import { callRepo, isRpcMethod, parsePublicArgs, REVALIDATES_SITE, RPC_METHODS } from "@/lib/data/rpc";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import type { Booking, BookingPayment, Donation, Member } from "@/lib/data/types";
import { sendBookingConfirmed, sendMemberApproved, sendReceipt } from "@/lib/notify";

/**
 * The browser's door to the data layer: POST { method, args } → { result }.
 * Methods are whitelisted in src/lib/data/rpc.ts; admin methods need a
 * signed-in admin. Errors come back as { error, code } with a 4xx/5xx status.
 */
export async function POST(request: NextRequest) {
  let body: { method?: unknown; args?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const method = typeof body.method === "string" ? body.method : "";
  let args = Array.isArray(body.args) ? body.args : [];
  if (!isRpcMethod(method)) return NextResponse.json({ error: "Unknown method" }, { status: 404 });

  const access = RPC_METHODS[method];
  const session = access === "admin" ? await getAdminSession() : null;
  const admin = session?.state === "ok" ? session.admin : null;
  if (access === "admin" && !admin) {
    const code = session?.state === "needs_mfa" ? "mfa" : "auth";
    return NextResponse.json({ error: code === "mfa" ? "2-step sign-in required" : "Admin sign-in required", code }, { status: 401 });
  }

  try {
    const publicForm = method === "bookings.createEnquiry" || method === "bookings.hold";
    if (publicForm) {
      // The form's bot check travels as a second argument; the repository never sees it.
      // A bot is answered as if it worked and nothing is stored.
      if (judgeFormGuard(args[1]) === "bot") return NextResponse.json({ result: null });
      args = args.slice(0, 1);
    }
    let safeArgs = access === "public" ? parsePublicArgs(method, args) : args;
    if (publicForm) {
      const { mobile } = safeArgs[0] as { mobile: string };
      if (!(await rateLimit(publicRules("enquiry", clientIp(request.headers), mobile))).ok) {
        return NextResponse.json(RATE_LIMITED, { status: 429 });
      }
    }
    // Who decided is taken from the session, never from the browser.
    if (admin && (method === "membership.approve" || method === "membership.reject" || method === "bookings.verifyPayment" || method === "bookings.rejectPayment")) {
      safeArgs = [safeArgs[0], admin.email || admin.id, ...safeArgs.slice(2)];
    }
    const result = await callRepo(createSupabaseRepos(), method, safeArgs);

    if (REVALIDATES_SITE.has(method)) {
      revalidateDonations();
      revalidateSite();
      revalidatePath("/", "layout");
    }
    // A new enquiry or hold changes only what the admin pages show; the public calendars are read live.
    if (publicForm) revalidatePath("/admin", "layout");

    // A receipt was just issued: send it to the donor's mobile after responding.
    if (method === "donations.verify" || method === "donations.create") {
      const d = result as Donation;
      if (d.status === "verified") after(() => sendReceipt(d.id, { onlyIfUnsent: true }));
    }
    if (method === "bookings.setStatus" && (result as Booking).status === "confirmed") {
      after(() => sendBookingConfirmed((result as Booking).id));
    }
    // The whole advance is in: that confirmed the booking (sendBookingConfirmed does nothing if it did not).
    if (method === "bookings.verifyPayment") after(() => sendBookingConfirmed((result as BookingPayment).bookingId));
    // A member number was just issued: send it and the card to their mobile after responding.
    if (method === "membership.approve") {
      const m = result as Member;
      after(() => sendMemberApproved(m.id, { onlyIfUnsent: true }));
    }

    return NextResponse.json({ result: result ?? null });
  } catch (e) {
    if (e instanceof BookingConflictError) return NextResponse.json({ error: e.message, code: "booking_conflict" }, { status: 409 });
    if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", code: "invalid" }, { status: 400 });
    if (e instanceof InputError) return NextResponse.json({ error: e.message, code: "invalid" }, { status: 400 });
    console.error(`rpc ${method} failed:`, e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
