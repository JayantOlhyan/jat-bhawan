import "server-only";
import { ROOMS_EVENT } from "../events";
import { formatDate } from "../format";
import { formatINR } from "../money";
import { MOBILE_RE } from "../schemas";
import { serviceClient } from "../supabase/server";
import { createSupabaseRepos } from "../data/supabase/repos";
import type { NotificationChannel, NotificationStatus } from "../data/types";
import { sendSms, sendWhatsApp, smsConfigured, whatsappConfigured, type SendResult } from "./providers";

/**
 * Sends a donor their e-receipt on the mobile number they gave: WhatsApp
 * first (with the receipt PDF attached), then SMS with a link if WhatsApp is
 * not set up or fails. Every attempt is logged in `notifications`, which the
 * admin shows on each donation, with a "Send again" button.
 */

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || "http://localhost:3000").replace(/\/$/, "");
}

export const receiptPageUrl = (id: string, locale: "hi" | "en" = "hi") => `${siteUrl()}/${locale}/receipt/${id}`;
export const receiptPdfUrl = (id: string, locale: "hi" | "en" = "hi") => `${siteUrl()}/api/receipts/${id}/pdf?lang=${locale}`;
export const cardPageUrl = (code: string, locale: "hi" | "en" = "hi") => `${siteUrl()}/${locale}/card/${code}`;
export const cardPdfUrl = (code: string, locale: "hi" | "en" = "hi") => `${siteUrl()}/api/card/${code}/pdf?lang=${locale}`;

type Log = {
  kind: "receipt" | "booking_confirmed" | "member_approved";
  donation_id?: string;
  booking_id?: string;
  member_id?: string;
  channel: NotificationChannel;
  to_number: string;
  status: NotificationStatus;
  provider_ref?: string;
  error?: string;
};

async function log(entry: Log) {
  const { error } = await serviceClient().from("notifications").insert(entry);
  if (error) console.error("notifications log failed:", error.message);
}

const result = (r: SendResult): Pick<Log, "status" | "provider_ref" | "error"> =>
  r.ok ? { status: "sent", provider_ref: r.ref } : { status: "failed", error: r.error.slice(0, 500) };

export interface DeliveryOutcome {
  sent: boolean;
  channel?: NotificationChannel;
  reason?: string;
}

/** WhatsApp, then SMS. Logs each attempt; never throws. */
async function deliver(
  base: Pick<Log, "kind" | "donation_id" | "booking_id" | "member_id">,
  to: string,
  whatsapp: (() => Promise<SendResult>) | null,
  sms: (() => Promise<SendResult>) | null,
): Promise<DeliveryOutcome> {
  if (!MOBILE_RE.test(to)) {
    await log({ ...base, channel: "sms", to_number: to, status: "skipped", error: "Not a valid 10-digit Indian mobile number" });
    return { sent: false, reason: "invalid number" };
  }
  if (whatsapp) {
    const r = await whatsapp();
    await log({ ...base, channel: "whatsapp", to_number: to, ...result(r) });
    if (r.ok) return { sent: true, channel: "whatsapp" };
  }
  if (sms) {
    const r = await sms();
    await log({ ...base, channel: "sms", to_number: to, ...result(r) });
    if (r.ok) return { sent: true, channel: "sms" };
  }
  if (!whatsapp && !sms) {
    await log({ ...base, channel: "sms", to_number: to, status: "skipped", error: "No WhatsApp or SMS provider is configured yet" });
    return { sent: false, reason: "not configured" };
  }
  return { sent: false, reason: "all channels failed" };
}

/** `onlyIfUnsent`: skip when a receipt was already delivered (the checkout handler and webhook can both fire). */
export async function sendReceipt(donationId: string, opts: { onlyIfUnsent?: boolean } = {}): Promise<DeliveryOutcome> {
  try {
    if (opts.onlyIfUnsent) {
      const { count } = await serviceClient()
        .from("notifications").select("id", { count: "exact", head: true })
        .eq("donation_id", donationId).eq("kind", "receipt").eq("status", "sent");
      if (count) return { sent: true, reason: "already sent" };
    }
    const repos = createSupabaseRepos();
    const [d, trust] = await Promise.all([repos.donations.get(donationId), repos.trust.get()]);
    if (!d || d.status !== "verified" || !d.receiptNo) return { sent: false, reason: "no receipt issued" };

    const amount = formatINR(d.amountPaise);
    const receiptNo = d.receiptNo;
    const link = receiptPageUrl(d.id);
    const waTemplate = process.env.WHATSAPP_RECEIPT_TEMPLATE || "donation_receipt";
    const smsTemplate = process.env.MSG91_RECEIPT_TEMPLATE_ID;

    return await deliver(
      { kind: "receipt", donation_id: d.id },
      d.donorMobile,
      whatsappConfigured()
        ? () =>
            sendWhatsApp(d.donorMobile, {
              name: waTemplate,
              language: process.env.WHATSAPP_TEMPLATE_LANG || "hi",
              document: { link: receiptPdfUrl(d.id), filename: `Receipt-${receiptNo.replace(/\//g, "-")}.pdf` },
              // Template body: {{1}} name, {{2}} amount, {{3}} receipt no., {{4}} trust name
              body: [d.donorName, amount, receiptNo, trust.nameHi],
            })
        : null,
      smsConfigured() && smsTemplate
        ? () => sendSms(d.donorMobile, smsTemplate, { name: d.donorName.slice(0, 30), amount, receipt: receiptNo, link })
        : null,
    );
  } catch (e) {
    console.error("sendReceipt failed:", e);
    return { sent: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

export async function sendBookingConfirmed(bookingId: string): Promise<DeliveryOutcome> {
  try {
    const repos = createSupabaseRepos();
    const b = (await repos.bookings.list()).find((x) => x.id === bookingId);
    if (!b || b.status !== "confirmed") return { sent: false, reason: "not confirmed" };
    const date = formatDate("hi", `${b.date}T06:30:00.000Z`);
    // Guest rooms have no slot: "2 कमरे, 3 रात" takes its place in the template.
    const slot = b.eventType === ROOMS_EVENT
      ? (b.rooms && b.nights ? `${b.rooms} कमरे, ${b.nights} रात` : "कमरे")
      : { full: "पूरा दिन", morning: "सुबह", evening: "शाम" }[b.slot];
    const waTemplate = process.env.WHATSAPP_BOOKING_TEMPLATE;
    const smsTemplate = process.env.MSG91_BOOKING_TEMPLATE_ID;
    return await deliver(
      { kind: "booking_confirmed", booking_id: b.id },
      b.mobile,
      whatsappConfigured() && waTemplate
        ? () => sendWhatsApp(b.mobile, { name: waTemplate, language: process.env.WHATSAPP_TEMPLATE_LANG || "hi", body: [b.name, date, slot] })
        : null,
      smsConfigured() && smsTemplate ? () => sendSms(b.mobile, smsTemplate, { name: b.name.slice(0, 30), date, slot }) : null,
    );
  } catch (e) {
    console.error("sendBookingConfirmed failed:", e);
    return { sent: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Tells a newly approved member their member number and sends their card:
 * WhatsApp with the card PDF attached, else SMS with the card link.
 * `onlyIfUnsent`: skip when it was already delivered (approving is idempotent,
 * so a second approve click must not message them twice).
 */
export async function sendMemberApproved(memberId: string, opts: { onlyIfUnsent?: boolean } = {}): Promise<DeliveryOutcome> {
  try {
    const db = serviceClient();
    if (opts.onlyIfUnsent) {
      const { count } = await db
        .from("notifications").select("id", { count: "exact", head: true })
        .eq("member_id", memberId).eq("kind", "member_approved").eq("status", "sent");
      if (count) return { sent: true, reason: "already sent" };
    }
    const { data: m, error } = await db.from("members").select("id, name, phone, member_no, card_code").eq("id", memberId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!m || !m.member_no || !m.card_code) return { sent: false, reason: "no member number issued" };
    const trust = await createSupabaseRepos().trust.get();

    const memberNo: string = m.member_no;
    const link = cardPageUrl(m.card_code);
    const mobile: string = (m.phone ?? "").trim();
    const waTemplate = process.env.WHATSAPP_MEMBER_TEMPLATE;
    const smsTemplate = process.env.MSG91_MEMBER_TEMPLATE_ID;

    return await deliver(
      { kind: "member_approved", member_id: m.id },
      mobile,
      whatsappConfigured() && waTemplate
        ? () =>
            sendWhatsApp(mobile, {
              name: waTemplate,
              language: process.env.WHATSAPP_TEMPLATE_LANG || "hi",
              document: { link: cardPdfUrl(m.card_code), filename: `Member-card-${memberNo}.pdf` },
              // Template body: {{1}} name, {{2}} member no., {{3}} trust name, {{4}} card link
              body: [m.name, memberNo, trust.nameHi, link],
            })
        : null,
      smsConfigured() && smsTemplate
        ? () => sendSms(mobile, smsTemplate, { name: String(m.name).slice(0, 30), member: memberNo, link })
        : null,
    );
  } catch (e) {
    console.error("sendMemberApproved failed:", e);
    return { sent: false, reason: e instanceof Error ? e.message : String(e) };
  }
}
