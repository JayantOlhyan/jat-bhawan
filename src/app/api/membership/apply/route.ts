import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { DUPLICATE_UTR, InputError } from "@/lib/data/repos";
import { createSupabaseRepos } from "@/lib/data/supabase/repos";
import { judgeFormGuard } from "@/lib/abuse/form-guard";
import { clientIp, publicRules, RATE_LIMITED, rateLimit } from "@/lib/abuse/rate-limit";
import { membershipFormSchema, upiMissing } from "@/lib/schemas";
import { serviceClient } from "@/lib/supabase/server";

const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Public membership application. multipart/form-data:
 *  - data: JSON of the form fields (checked again here with the same schema)
 *  - photo: optional JPEG / PNG / WebP up to 5 MB, stored in the PRIVATE
 *    "applications" bucket; it is only published when the office approves.
 * The fee comes from the plan on the server, never from the browser.
 */
export async function POST(request: NextRequest) {
  const repos = createSupabaseRepos();
  let photoPath: string | undefined;
  try {
    const form = await request.formData();
    const raw = JSON.parse(String(form.get("data") ?? "{}"));
    // A bot (honeypot filled, or sent in under 3 s) is answered as if it worked; nothing is stored.
    if (judgeFormGuard({ website: raw?.website, startedAt: raw?.startedAt }) === "bot") return NextResponse.json({ id: crypto.randomUUID() });
    const [plans, trust] = await Promise.all([repos.membership.plansPublic(), repos.trust.get()]);
    const plan = plans.find((p) => p.id === raw?.planId);
    if (!plan) return NextResponse.json({ error: "This membership plan is not open.", code: "invalid" }, { status: 400 });
    const v = membershipFormSchema({ needsUtr: plan.feePaise > 0 && !!trust.upiManual && !upiMissing(trust) }).parse(raw);

    if (!(await rateLimit(publicRules("membership", clientIp(request.headers), v.mobile))).ok) {
      return NextResponse.json(RATE_LIMITED, { status: 429 });
    }

    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) {
      const ext = TYPES[photo.type];
      if (!ext) return NextResponse.json({ error: "Use a JPEG, PNG or WebP photo", code: "photo" }, { status: 400 });
      if (photo.size > MAX_BYTES) return NextResponse.json({ error: "Photo is larger than 5 MB", code: "photo" }, { status: 400 });
      photoPath = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
      const { error } = await serviceClient().storage.from("applications").upload(photoPath, photo, { contentType: photo.type, upsert: false });
      if (error) throw new Error(`photo upload: ${error.message}`);
    }

    const { id } = await repos.membership.apply({
      planId: plan.id,
      name: v.name,
      nameHi: v.nameHi || undefined,
      fatherName: v.fatherName,
      gotra: v.gotra || "",
      village: v.village,
      address: v.address || "",
      dob: v.dob || undefined,
      mobile: v.mobile,
      email: v.email || undefined,
      photoPath,
      proposerName: v.proposerName || "",
      consentDisplay: v.consentDisplay,
      paymentRef: v.utr || undefined,
    });
    revalidatePath("/admin", "layout");
    return NextResponse.json({ id });
  } catch (e) {
    // Don't keep a photo for an application that wasn't saved.
    if (photoPath) await serviceClient().storage.from("applications").remove([photoPath]).catch(() => {});
    if (e instanceof InputError && e.message === DUPLICATE_UTR) return NextResponse.json({ error: DUPLICATE_UTR, code: "duplicate_utr" }, { status: 409 });
    if (e instanceof InputError) return NextResponse.json({ error: e.message, code: "invalid" }, { status: 400 });
    if (e instanceof ZodError || e instanceof SyntaxError) return NextResponse.json({ error: "Invalid input", code: "invalid" }, { status: 400 });
    console.error("membership apply failed:", e);
    return NextResponse.json({ error: "Could not save the application" }, { status: 500 });
  }
}
