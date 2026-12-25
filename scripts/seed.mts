/**
 * Loads the starting data into an empty Supabase project:
 *  - reference data: funds, tiers, trust details, the 36 bundled photos;
 *  - with --samples: the demo's sample donations, members, committee and
 *    bookings, flagged is_sample (Admin → Dashboard → "Remove sample data").
 * Each table is filled only when it is empty, so running it twice is safe.
 *
 * Run: npx tsx --env-file=.env.local scripts/seed.mts [--samples]
 */
import { createClient } from "@supabase/supabase-js";
import { SEED_BOOKINGS, SEED_COMMITTEE, SEED_DONATIONS, SEED_FUNDS, SEED_MEMBERS, SEED_TIERS, SEED_TRUST } from "../src/lib/data/seed";
import { HALL_PREVIEW, PHOTO_SECTIONS, photoSrc } from "../src/lib/photos";
import { parseReceiptNo } from "../src/lib/receipt";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
const db = createClient(url, key, { auth: { persistSession: false } });
const samples = process.argv.includes("--samples");

async function fillIfEmpty(table: string, rows: object[]) {
  const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
  if (error) throw new Error(`${table}: ${error.message}`);
  if (count) return console.log(`${table}: already has ${count} rows, skipped`);
  for (let i = 0; i < rows.length; i += 500) {
    const { error: e } = await db.from(table).insert(rows.slice(i, i + 500));
    if (e) throw new Error(`${table}: ${e.message}`);
  }
  console.log(`${table}: inserted ${rows.length}`);
}

await fillIfEmpty("funds", SEED_FUNDS.map((f) => ({ id: f.id, slug: f.slug, name_hi: f.nameHi, name_en: f.nameEn, sort_order: f.sortOrder })));
await fillIfEmpty("tiers", SEED_TIERS.map((t) => ({ id: t.id, name_hi: t.nameHi, name_en: t.nameEn, min_amount_paise: t.minAmountPaise, sort_order: t.sortOrder })));
const t = SEED_TRUST;
await fillIfEmpty("trust_settings", [{ id: 1, name_hi: t.nameHi, name_en: t.nameEn, reg_no: t.regNo, address_hi: t.addressHi, address_en: t.addressEn, has_80g: t.has80g, receipt_prefix: t.receiptPrefix, phone: t.phone, email: t.email }]);
let order = 0;
await fillIfEmpty("photos", PHOTO_SECTIONS.flatMap((s) => s.photos.map((p) => ({
  id: p.id, section: s.section, src: photoSrc(p.id), width: p.width, height: p.height, focus: p.focus ?? null,
  sort_order: ++order, visible: true, on_hall_page: HALL_PREVIEW.includes(p.id),
}))));

if (samples) {
  await fillIfEmpty("donations", SEED_DONATIONS.map((d) => ({
    fund_id: d.fundId, amount_paise: d.amountPaise, donor_name: d.donorName, donor_father_name: d.donorFatherName,
    donor_village: d.donorVillage, donor_gotra: d.donorGotra ?? null, donor_mobile: d.donorMobile, donor_email: d.donorEmail ?? null,
    display: d.display, source: d.source, status: d.status, receipt_no: d.receiptNo ?? null, payment_ref: d.paymentRef ?? null,
    void_reason: d.voidReason ?? null, donated_at: d.donatedAt, verified_at: d.verifiedAt ?? null, is_sample: true,
  })));
  // Receipt counters continue after the sample receipt numbers.
  const max = new Map<string, number>();
  for (const d of SEED_DONATIONS) {
    const p = d.receiptNo ? parseReceiptNo(d.receiptNo) : null;
    if (p) max.set(`${p.prefix}|${p.fy}`, Math.max(max.get(`${p.prefix}|${p.fy}`) ?? 0, p.seq));
  }
  const { error } = await db.from("receipt_counters").upsert([...max].map(([k, v]) => ({ prefix: k.split("|")[0], fy: k.split("|")[1], last_seq: v })));
  if (error) throw new Error(`receipt_counters: ${error.message}`);
  await fillIfEmpty("members", SEED_MEMBERS.map((m) => ({
    name: m.name, name_hi: m.nameHi ?? null, father_name: m.fatherName, gotra: m.gotra, village: m.village, member_type: m.memberType,
    phone: m.phone ?? null, phone_public: m.phonePublic, consent_display: m.consentDisplay, is_sample: true,
  })));
  await fillIfEmpty("committee", SEED_COMMITTEE.map((c) => ({
    post_hi: c.postHi, post_en: c.postEn, post_rank: c.postRank, name: c.name, name_hi: c.nameHi ?? null, father_name: c.fatherName,
    term_label: c.termLabel, phone: c.phone ?? null, phone_public: c.phonePublic, is_sample: true,
  })));
  await fillIfEmpty("bookings", SEED_BOOKINGS.map((b) => ({
    date: b.date, slot: b.slot, hall: b.hall, status: b.status, name: b.name, mobile: b.mobile, event_type: b.eventType, guests: b.guests,
    message: b.message, rooms: b.rooms ?? null, nights: b.nights ?? null, created_at: b.createdAt, is_sample: true,
  })));
}
console.log("Done.");
