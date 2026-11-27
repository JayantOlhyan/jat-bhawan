import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { layout, sendEmail } from "./email";
import { formatINR } from "./money";

/**
 * Emails sent after successful actions (best effort). Called by the gateway
 * with the service client. Each one reads only what it needs.
 */

const origin = () => process.env.NEXT_PUBLIC_SITE_URL ?? "";

async function trustNames(sb: SupabaseClient) {
  const { data } = await sb.from("trust_settings").select("name_hi, name_en").eq("id", 1).single();
  return { trustHi: data?.name_hi ?? "जाट भवन", trustEn: data?.name_en ?? "Jat Bhawan" };
}

export async function notifyDonationVerified(sb: SupabaseClient, donationId: string) {
  const { data: d } = await sb.from("donations").select("id, donor_name, donor_email, amount_paise, receipt_no, status").eq("id", donationId).single();
  if (!d?.donor_email || d.status !== "verified") return;
  const t = await trustNames(sb);
  await sendEmail({
    to: d.donor_email,
    subject: `दान रसीद ${d.receipt_no} · Donation receipt`,
    html: layout({
      ...t,
      hi: [`आदरणीय ${d.donor_name},`, `आपके ${formatINR(d.amount_paise)} के दान के लिए हार्दिक धन्यवाद। आपकी रसीद क्रमांक ${d.receipt_no} है।`],
      en: [`Dear ${d.donor_name},`, `Thank you for your donation of ${formatINR(d.amount_paise)}. Your receipt number is ${d.receipt_no}.`],
      links: [
        { label: "रसीद · Receipt", url: `${origin()}/api/pdf/receipt/${d.id}` },
        { label: "सम्मान पत्र · Certificate", url: `${origin()}/api/pdf/certificate/${d.id}` },
      ],
    }),
  });
}

export async function notifyMemberApproved(sb: SupabaseClient, applicationId: string) {
  const { data: a } = await sb.from("membership_applications").select("email, name, member_id").eq("id", applicationId).single();
  if (!a?.email || !a.member_id) return;
  const { data: m } = await sb.from("members").select("member_no, card_code").eq("id", a.member_id).single();
  if (!m) return;
  const t = await trustNames(sb);
  await sendEmail({
    to: a.email,
    subject: `सदस्यता स्वीकृत · Membership approved (${m.member_no})`,
    html: layout({
      ...t,
      hi: [`आदरणीय ${a.name},`, `आपकी सदस्यता स्वीकृत हो गई है। आपका सदस्य क्रमांक ${m.member_no} है।`],
      en: [`Dear ${a.name},`, `Your membership has been approved. Your member number is ${m.member_no}.`],
      links: [{ label: "सदस्यता कार्ड · Member card", url: `${origin()}/api/pdf/member-card/${m.card_code}` }],
    }),
  });
}

export async function notifyBookingConfirmed(sb: SupabaseClient, bookingId: string) {
  const { data: b } = await sb.from("bookings").select("email, name, booking_no, date_from, status, resources(name_hi, name_en)").eq("id", bookingId).single();
  if (!b?.email || b.status !== "confirmed") return;
  const r = (b.resources ?? {}) as { name_hi?: string; name_en?: string };
  const t = await trustNames(sb);
  await sendEmail({
    to: b.email,
    subject: `बुकिंग पक्की · Booking confirmed (${b.booking_no})`,
    html: layout({
      ...t,
      hi: [`आदरणीय ${b.name},`, `${r.name_hi ?? ""} के लिए ${b.date_from} की आपकी बुकिंग (${b.booking_no}) पक्की हो गई है।`],
      en: [`Dear ${b.name},`, `Your booking ${b.booking_no} for ${r.name_en ?? ""} on ${b.date_from} is confirmed. The office will share the confirmation slip.`],
      links: [],
    }),
  });
}
