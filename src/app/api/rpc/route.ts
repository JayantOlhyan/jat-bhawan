import { revalidatePath } from "next/cache";
import { after, NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { getAdmin } from "@/lib/admin-auth";
import { BookingConflictError, InputError } from "@/lib/data/repos";
import { callRepo, isRpcMethod, parsePublicArgs, REVALIDATES_SITE, RPC_METHODS } from "@/lib/data/rpc";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import type { Booking, Donation } from "@/lib/data/types";
import { sendBookingConfirmed, sendReceipt } from "@/lib/notify";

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
  const args = Array.isArray(body.args) ? body.args : [];
  if (!isRpcMethod(method)) return NextResponse.json({ error: "Unknown method" }, { status: 404 });

  const access = RPC_METHODS[method];
  const admin = access === "admin" ? await getAdmin() : null;
  if (access === "admin" && !admin) {
    return NextResponse.json({ error: "Admin sign-in required", code: "auth" }, { status: 401 });
  }

  try {
    let safeArgs = access === "public" ? parsePublicArgs(method, args) : args;
    // Who decided is taken from the session, never from the browser.
    if (admin && (method === "membership.approve" || method === "membership.reject")) {
      safeArgs = [safeArgs[0], admin.email || admin.id, ...safeArgs.slice(2)];
    }
    const result = await callRepo(createSupabaseRepos(), method, safeArgs);

    if (REVALIDATES_SITE.has(method)) revalidatePath("/", "layout");

    // A receipt was just issued: send it to the donor's mobile after responding.
    if (method === "donations.verify" || method === "donations.create") {
      const d = result as Donation;
      if (d.status === "verified") after(() => sendReceipt(d.id, { onlyIfUnsent: true }));
    }
    if (method === "bookings.setStatus" && (result as Booking).status === "confirmed") {
      after(() => sendBookingConfirmed((result as Booking).id));
    }

    return NextResponse.json({ result: result ?? null });
  } catch (e) {
    if (e instanceof BookingConflictError) return NextResponse.json({ error: e.message, code: "booking_conflict" }, { status: 409 });
    if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", code: "invalid" }, { status: 400 });
    if (e instanceof InputError) return NextResponse.json({ error: e.message, code: "invalid" }, { status: 400 });
    console.error(`rpc ${method} failed:`, e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Server error" }, { status: 500 });
  }
}
