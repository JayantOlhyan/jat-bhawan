import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { DUPLICATE_UTR, InputError } from "@/lib/data/repos";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { rupeesToPaise } from "@/lib/money";
import { createOrder, razorpayConfigured, razorpayKeyId, testPaymentsAllowed } from "@/lib/payments/razorpay";
import { clientIp, publicRules, RATE_LIMITED, rateLimit } from "@/lib/abuse/rate-limit";
import { judgeFormGuard } from "@/lib/abuse/form-guard";
import { donationFormSchema, upiMissing } from "@/lib/schemas";
import { serviceClient } from "@/lib/supabase/server";

/**
 * Starts a donation from the public form.
 *  - manual UPI on: saves it as "pending" with the donor's UTR; the office verifies it.
 *  - Razorpay set up: saves it as "created" and opens a Razorpay order for the amount.
 *  - neither (development): the built-in test-payment dialog.
 * The amount, fund and donor details are validated here again, not only in the form.
 */
export async function POST(request: NextRequest) {
  const repos = createSupabaseRepos();
  try {
    const body = (await request.json()) as Record<string, unknown>;
    // A bot (honeypot filled, or sent in under 3 s) is answered as if it worked; nothing is stored.
    if (judgeFormGuard({ website: body?.website, startedAt: body?.startedAt }) === "bot") {
      return NextResponse.json({ id: crypto.randomUUID(), mode: "upi" });
    }
    const [trust, funds] = await Promise.all([repos.trust.get(), repos.funds.list()]);
    const upiManual = !!trust.upiManual;
    if (upiMissing(trust)) {
      return NextResponse.json({ error: "Online donation is not open yet", code: "no_upi" }, { status: 503 });
    }
    const v = donationFormSchema({ has80g: trust.has80g, upiManual }).parse(body);
    if (!funds.some((f) => f.id === v.fundId)) return NextResponse.json({ error: "Unknown fund" }, { status: 400 });

    if (!upiManual && !razorpayConfigured() && !testPaymentsAllowed()) {
      return NextResponse.json({ error: "Online payment is not set up yet", code: "no_gateway" }, { status: 503 });
    }
    if (!(await rateLimit(publicRules("donate", clientIp(request.headers), v.donorMobile))).ok) {
      return NextResponse.json(RATE_LIMITED, { status: 429 });
    }

    const donation = await repos.donations.create({
      fundId: v.fundId,
      amountPaise: rupeesToPaise(v.amountRupees),
      donorName: v.donorName,
      donorFatherName: v.donorFatherName,
      donorVillage: v.donorVillage,
      donorGotra: v.donorGotra || undefined,
      donorMobile: v.donorMobile,
      donorEmail: v.donorEmail || undefined,
      donorPan: trust.has80g ? v.donorPan || undefined : undefined,
      display: v.display,
      source: upiManual ? "upi_manual" : "online",
      paymentRef: upiManual ? v.utr : undefined,
    });

    if (upiManual) {
      revalidatePath("/admin", "layout");
      return NextResponse.json({ id: donation.id, mode: "upi" });
    }

    if (razorpayConfigured()) {
      const order = await createOrder(donation.amountPaise, donation.id, donation.fundId);
      const { error } = await serviceClient().from("donations").update({ gateway_order_id: order.id }).eq("id", donation.id);
      if (error) throw new Error(error.message);
      return NextResponse.json({
        id: donation.id,
        mode: "razorpay",
        keyId: razorpayKeyId(),
        orderId: order.id,
        amountPaise: donation.amountPaise,
        trustName: trust.nameEn,
        prefill: { name: donation.donorName, contact: donation.donorMobile, email: donation.donorEmail ?? "" },
      });
    }

    return NextResponse.json({ id: donation.id, mode: "test" });
  } catch (e) {
    if (e instanceof InputError && e.message === DUPLICATE_UTR) {
      return NextResponse.json({ error: DUPLICATE_UTR, code: "duplicate_utr" }, { status: 409 });
    }
    if (e instanceof SyntaxError) return NextResponse.json({ error: "Invalid JSON", code: "invalid" }, { status: 400 });
    if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", code: "invalid", issues: e.issues }, { status: 400 });
    console.error("donate failed:", e);
    return NextResponse.json({ error: "Could not start the donation" }, { status: 500 });
  }
}
