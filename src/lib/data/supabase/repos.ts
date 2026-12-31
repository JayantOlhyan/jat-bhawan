import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { ROOMS_EVENT } from "../../events";
import { fyLabel, istDateKey, istParts } from "../../fy";
import { invitationInputSchema, isInviteSlug, slugify } from "../../invitations";
import { assertPaise } from "../../money";
import { newsInputSchema } from "../../news";
import { indianE164 } from "../../real";
import { donationDisplaySchema, PAY_TOKEN_RE, UPI_ID_RE } from "../../schemas";
import { holdDeadline, isHeld } from "../../holds";
import { bookedByNight, type RoomStay } from "../../rooms";
import { matchesSearch } from "../../search";
import { serviceClient } from "../../supabase/server";
import { DONATIONS_TAG, SITE_TAG } from "../cache";
import { toPublicDonation } from "../public";
import {
  BOOKING_CODES,
  BookingConflictError,
  InputError,
  type AdminDonationFilter,
  type FundTotals,
  type PublicDonationQuery,
  type Repos,
} from "../repos";
import type {
  Booking,
  BookingPayment,
  BookingRates,
  CommitteePost,
  ContentOverride,
  Donation,
  Fund,
  Invitation,
  Member,
  MemberCard,
  MembershipApplication,
  MembershipPlan,
  NewsPost,
  OfficeContact,
  OutgoingMessage,
  PublicDonation,
  SitePhoto,
  Tier,
  TrustSettings,
} from "../types";

/* eslint-disable @typescript-eslint/no-explicit-any -- rows are mapped field by field below */
type Row = Record<string, any>;

const undef = <T,>(v: T | null): T | undefined => (v === null ? undefined : v);

function check<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) {
    if (res.error.message.includes("BOOKING_CONFLICT")) throw new BookingConflictError();
    // Raised by the booking and UTR rules (migrations 0009, 0018, 0019, 0021), always as the bare code.
    const code = BOOKING_CODES.find((c) => res.error!.message.includes(c));
    if (code) throw new InputError(code);
    // Raised by verify_donation() for a donation in the wrong state, and by check constraints.
    if (/^Cannot verify|not found$/.test(res.error.message) || res.error.code === "23514") throw new InputError(res.error.message);
    throw new Error(res.error.message);
  }
  return res.data as T;
}

// ── Row mappers (snake_case ↔ camelCase) ────────────────────────────────
const toFund = (r: Row): Fund => ({ id: r.id, slug: r.slug, nameHi: r.name_hi, nameEn: r.name_en, sortOrder: r.sort_order, active: r.active });
const fromFund = (f: Omit<Fund, "id">) => ({ slug: f.slug, name_hi: f.nameHi, name_en: f.nameEn, sort_order: f.sortOrder, active: f.active ?? true });

const toTier = (r: Row): Tier => ({ id: r.id, nameHi: r.name_hi, nameEn: r.name_en, minAmountPaise: Number(r.min_amount_paise), sortOrder: r.sort_order });
const fromTier = (t: Omit<Tier, "id">) => ({ name_hi: t.nameHi, name_en: t.nameEn, min_amount_paise: t.minAmountPaise, sort_order: t.sortOrder });

const toTrust = (r: Row): TrustSettings => ({
  nameHi: r.name_hi, nameEn: r.name_en, regNo: r.reg_no, addressHi: r.address_hi, addressEn: r.address_en,
  has80g: r.has_80g, receiptPrefix: r.receipt_prefix, phone: r.phone, email: r.email,
  whatsapp: r.whatsapp, upiId: r.upi_id, upiManual: r.upi_manual, signatory: r.signatory, receiptsLive: r.receipts_live,
  mapUrl: r.map_url ?? "",
});
function fromTrust(p: Partial<TrustSettings>): Row {
  const map: Record<Exclude<keyof TrustSettings, "contact">, string> = {
    nameHi: "name_hi", nameEn: "name_en", regNo: "reg_no", addressHi: "address_hi", addressEn: "address_en",
    has80g: "has_80g", receiptPrefix: "receipt_prefix", phone: "phone", email: "email",
    whatsapp: "whatsapp", upiId: "upi_id", upiManual: "upi_manual", signatory: "signatory", receiptsLive: "receipts_live", mapUrl: "map_url",
  };
  const out: Row = { updated_at: new Date().toISOString() };
  for (const [k, v] of Object.entries(p)) if (v !== undefined && k in map) out[map[k as keyof typeof map]] = v;
  return out;
}

const toDonation = (r: Row): Donation => ({
  id: r.id, fundId: r.fund_id, amountPaise: Number(r.amount_paise),
  donorName: r.donor_name, donorFatherName: r.donor_father_name, donorVillage: r.donor_village,
  donorNameEn: undef(r.donor_name_en ?? null), donorVillageEn: undef(r.donor_village_en ?? null),
  isLegacy: !!r.is_legacy, registerNo: r.register_no == null ? undefined : Number(r.register_no),
  donorGotra: undef(r.donor_gotra), donorMobile: r.donor_mobile, donorEmail: undef(r.donor_email), donorPan: undef(r.donor_pan),
  display: r.display, source: r.source, status: r.status, receiptNo: undef(r.receipt_no),
  paymentRef: undef(r.payment_ref), voidReason: undef(r.void_reason),
  donatedAt: new Date(r.donated_at).toISOString(), verifiedAt: r.verified_at ? new Date(r.verified_at).toISOString() : undefined,
});

const toMember = (r: Row): Member => ({
  id: r.id, name: r.name, nameHi: undef(r.name_hi), fatherName: r.father_name, gotra: r.gotra, village: r.village,
  memberType: r.member_type, photo: undef(r.photo), phone: undef(r.phone), phonePublic: r.phone_public, consentDisplay: r.consent_display,
  memberNo: undef(r.member_no), email: undef(r.email), validTill: undef(r.valid_till), cardCode: undef(r.card_code),
  showName: r.show_name ?? true, showPhoto: r.show_photo ?? true,
});

const toPlan = (r: Row): MembershipPlan => ({
  id: r.id, memberType: r.member_type, nameHi: r.name_hi, nameEn: r.name_en, feePaise: Number(r.fee_paise),
  validityMonths: undef(r.validity_months), active: r.active, sortOrder: r.sort_order,
});
const fromPlan = (p: Omit<MembershipPlan, "id">) => ({
  member_type: p.memberType, name_hi: p.nameHi, name_en: p.nameEn, fee_paise: p.feePaise,
  validity_months: p.validityMonths ?? null, active: p.active, sort_order: p.sortOrder,
});
const toApplication = (r: Row): MembershipApplication => ({
  id: r.id, planId: r.plan_id, status: r.status, name: r.name, nameHi: undef(r.name_hi), fatherName: r.father_name,
  gotra: r.gotra, village: r.village, address: r.address, dob: undef(r.dob), mobile: r.mobile, email: undef(r.email),
  photoPath: undef(r.photo_path), proposerName: r.proposer_name, consentDisplay: r.consent_display, feePaise: Number(r.fee_paise),
  paymentSource: undef(r.payment_source), paymentRef: undef(r.payment_ref), decidedBy: undef(r.decided_by),
  decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : undefined, rejectReason: undef(r.reject_reason),
  memberId: undef(r.member_id), createdAt: new Date(r.created_at).toISOString(),
});
const fromMember = (m: Omit<Member, "id">) => ({
  name: m.name, name_hi: m.nameHi || null, father_name: m.fatherName, gotra: m.gotra, village: m.village,
  member_type: m.memberType, photo: m.photo || null, phone: m.phone || null, phone_public: m.phonePublic, consent_display: m.consentDisplay,
  show_name: m.showName, show_photo: m.showPhoto,
  // Left as they are when the caller does not send them; "" clears.
  ...(m.email === undefined ? {} : { email: m.email || null }),
  ...(m.validTill === undefined ? {} : { valid_till: m.validTill || null }),
});

const toCommittee = (r: Row): CommitteePost => ({
  id: r.id, postHi: r.post_hi, postEn: r.post_en, postRank: r.post_rank, name: r.name, nameHi: undef(r.name_hi),
  fatherName: r.father_name, photo: undef(r.photo), termLabel: r.term_label, phone: undef(r.phone), phonePublic: r.phone_public,
  visible: r.visible ?? true, showName: r.show_name ?? true, showPhoto: r.show_photo ?? true, onHome: r.on_home ?? false, isContact: r.is_contact ?? false,
});
const fromCommittee = (c: Omit<CommitteePost, "id">) => ({
  post_hi: c.postHi, post_en: c.postEn, post_rank: c.postRank, name: c.name, name_hi: c.nameHi || null,
  father_name: c.fatherName, photo: c.photo || null, term_label: c.termLabel, phone: c.phone || null, phone_public: c.phonePublic,
  visible: c.visible, show_name: c.showName, show_photo: c.showPhoto, on_home: c.onHome, is_contact: c.isContact,
});

/** What the public may see of a person: hidden parts are blanked here, so they never reach the browser. */
function publicPerson<T extends Pick<Member, "name" | "nameHi" | "fatherName" | "photo" | "phone" | "phonePublic" | "showName" | "showPhoto">>(p: T): T {
  return {
    ...p,
    ...(p.showName ? {} : { name: "", nameHi: undefined, fatherName: "" }),
    ...(p.showPhoto ? {} : { photo: undefined }),
    ...(p.phonePublic ? {} : { phone: undefined }),
  };
}

const toBooking = (r: Row): Booking => ({
  id: r.id, date: r.date, slot: r.slot, hall: r.hall ?? null, status: r.status, name: r.name, mobile: r.mobile, eventType: r.event_type,
  guests: r.guests, message: r.message, adminNote: r.admin_note,
  amountPaise: r.amount_paise === null ? null : Number(r.amount_paise),
  advancePaise: r.advance_paise === null ? null : Number(r.advance_paise),
  rooms: r.rooms ?? null, nights: r.nights ?? null,
  advanceDuePaise: r.advance_due_paise == null ? null : Number(r.advance_due_paise), payToken: r.pay_token ?? null,
  holdExpiresAt: r.hold_expires_at ? new Date(r.hold_expires_at).toISOString() : null,
  ...(Array.isArray(r.booking_payments) ? { payments: r.booking_payments.map(toPayment).sort((a: BookingPayment, b: BookingPayment) => b.createdAt.localeCompare(a.createdAt)) } : {}),
  createdAt: new Date(r.created_at).toISOString(),
});

const toPayment = (r: Row): BookingPayment => ({
  id: r.id, bookingId: r.booking_id, amountPaise: Number(r.amount_paise), paymentRef: r.payment_ref, status: r.status,
  rejectReason: undef(r.reject_reason), decidedBy: undef(r.decided_by),
  decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : undefined, createdAt: new Date(r.created_at).toISOString(),
});

const paise = (v: unknown): number | null => (v == null ? null : Number(v));
const toRates = (r: Row): BookingRates => ({
  roomsTotal: r.rooms_total, hallFullPaise: paise(r.hall_full_paise), hallHalfPaise: paise(r.hall_half_paise),
  roomNightPaise: paise(r.room_night_paise), advancePercent: r.advance_percent ?? null,
  requestHoldHours: r.request_hold_hours, payHoldHours: r.pay_hold_hours,
});

/** Guest rooms are not a hall, whatever the form sent. */
const hallFor = (input: { eventType: string; hall?: Booking["hall"] }) => (input.eventType === ROOMS_EVENT ? null : input.hall ?? null);
/** Rooms and nights belong to guest rooms only. */
const staysFor = (input: { eventType: string; rooms?: number | null; nights?: number | null }) =>
  input.eventType === ROOMS_EVENT ? { rooms: input.rooms ?? null, nights: input.nights ?? null } : { rooms: null, nights: null };

const toPhoto = (r: Row): SitePhoto => ({
  id: r.id, section: r.section, src: r.src, width: r.width, height: r.height, focus: undef(r.focus),
  sortOrder: r.sort_order, visible: r.visible, onHallPage: r.on_hall_page,
});
const fromPhoto = (p: Omit<SitePhoto, "id">) => ({
  section: p.section, src: p.src, width: p.width, height: p.height, focus: p.focus || null,
  sort_order: p.sortOrder, visible: p.visible, on_hall_page: p.onHallPage,
});

const toInvitation = (r: Row): Invitation => ({
  id: r.id, slug: r.slug, titleHi: r.title_hi, titleEn: r.title_en, bodyHi: r.body_hi, bodyEn: r.body_en,
  eventAt: new Date(r.event_at).toISOString(), venueHi: r.venue_hi, venueEn: r.venue_en, mapUrl: undef(r.map_url),
  cover: undef(r.cover_src), isPublished: r.is_published, updatedAt: new Date(r.updated_at).toISOString(),
});

const toNews = (r: Row): NewsPost => ({
  id: r.id, slug: r.slug, kind: r.kind, titleHi: r.title_hi, titleEn: r.title_en, bodyHi: r.body_hi, bodyEn: r.body_en,
  author: r.author, showAuthor: r.show_author, cover: undef(r.cover_src), images: r.images ?? [], date: r.news_date,
  isPublished: r.is_published, updatedAt: new Date(r.updated_at).toISOString(),
});
const toPublicNews = (r: Row): NewsPost => {
  const n = toNews(r);
  return n.showAuthor ? n : { ...n, author: "" };
};

const toMessage = (r: Row): OutgoingMessage => ({
  id: r.id, kind: r.kind, donationId: undef(r.donation_id), bookingId: undef(r.booking_id), memberId: undef(r.member_id), channel: r.channel,
  toNumber: r.to_number, status: r.status, providerRef: undef(r.provider_ref), error: undef(r.error),
  createdAt: new Date(r.created_at).toISOString(),
});

const byNewest = (a: { donatedAt: string }, b: { donatedAt: string }) => b.donatedAt.localeCompare(a.donatedAt);

/** Supabase returns at most 1000 rows per request; page through everything. */
async function selectAll(build: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: PostgrestError | null }>): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await build(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export interface SupabaseReposOptions {
  /**
   * Read the public donation list through the Next data cache (tag "donations",
   * see ../cache.ts), and tiers, funds and the trust's details under tag "site".
   * For page renders only: /api/rpc reads fresh, because the browser refetches
   * the moment Realtime reports a change, which can be before the tag is cleared.
   */
  cachePublic?: boolean;
}

export function createSupabaseRepos(db: SupabaseClient = serviceClient(), opts: SupabaseReposOptions = {}): Repos {
  const tiersFresh = async () => check(await db.from("tiers").select("*").order("sort_order")).map(toTier);

  /** Page renders: small site data from the data cache (tag "site"), read once per repos instance. */
  const siteCached = <T,>(key: string, load: () => Promise<T>): (() => Promise<T>) => {
    if (!opts.cachePublic) return load;
    const cached = unstable_cache(load, [key], { tags: [SITE_TAG], revalidate: 3600 });
    let memo: Promise<T> | null = null;
    return () =>
      (memo ??= cached().catch((e) => {
        memo = null;
        throw e;
      }));
  };
  const tiersList = siteCached("site-tiers-v1", tiersFresh);
  const fundsActive = siteCached("site-funds-v1", async () =>
    check(await db.from("funds").select("*").eq("active", true).order("sort_order")).map(toFund),
  );
  const committeePublic = siteCached("site-committee-v1", async () =>
    check(await db.from("committee").select("*").eq("visible", true).order("post_rank").order("name")).map(toCommittee).map(publicPerson),
  );
  const trustGet = siteCached("site-trust-v2", async () => {
    const [row, people] = await Promise.all([db.from("trust_settings").select("*").eq("id", 1).single(), committeePublic()]);
    const c = people.find((p) => p.isContact && indianE164(p.phone));
    const contact: OfficeContact | undefined = c && {
      name: c.name, nameHi: c.nameHi ?? "", postHi: c.postHi, postEn: c.postEn, phone: indianE164(c.phone)!.slice(3),
    };
    return { ...toTrust(check(row)), contact };
  });

  // Public projection: only verified rows, and only the columns a public view may use.
  const loadPublic = async (): Promise<PublicDonation[]> => {
    const [rows, tiers] = await Promise.all([
      selectAll((a, b) =>
        db.from("donations")
          .select("id, fund_id, amount_paise, donor_name, donor_father_name, donor_village, donor_name_en, donor_village_en, is_legacy, display, status, donated_at")
          .eq("status", "verified").order("donated_at", { ascending: false }).range(a, b),
      ),
      // Fresh, not the "site" cache: this list has its own tag and must match the tiers it was built with.
      tiersFresh(),
    ]);
    return rows
      .map((r) => toPublicDonation({ ...toDonation({ ...r, donor_mobile: "" }) }, tiers))
      .filter((d): d is PublicDonation => d !== null)
      .sort(byNewest);
  };
  const loadPublicCached = opts.cachePublic
    ? unstable_cache(loadPublic, ["public-donations-v1"], { tags: [DONATIONS_TAG], revalidate: 3600 })
    : loadPublic;
  // One read per repos instance; getServerRepos() is React cache()d, so that is one per request.
  let publicMemo: Promise<PublicDonation[]> | null = null;
  const publicAll = (): Promise<PublicDonation[]> => {
    publicMemo ??= loadPublicCached().catch((e) => {
      publicMemo = null;
      throw e;
    });
    return publicMemo;
  };

  const publicFiltered = async (q: Omit<PublicDonationQuery, "page" | "pageSize" | "sort">) =>
    (await publicAll()).filter(
      (d) =>
        (!q.fundId || d.fundId === q.fundId) &&
        (!q.fy || (!d.legacy && d.fy === q.fy)) &&
        (!q.tierId || (q.tierId === "private" ? d.tierId === null : d.tierId === q.tierId)) &&
        matchesSearch(q.search, [d.donorName, d.donorVillage, d.donorFatherName, d.donorNameEn, d.donorVillageEn]),
    );

  const getDonation = async (id: string): Promise<Donation | null> => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const r = check(await db.from("donations").select("*").eq("id", id).maybeSingle());
    return r ? toDonation(r) : null;
  };

  const repos: Repos = {
    donations: {
      async latestPublic(limit) {
        // The ticker is "latest donations": register entries are not new.
        return (await publicAll()).filter((d) => !d.legacy).slice(0, limit);
      },
      async listPublic(q) {
        // Bounded here too, for server callers (the browser's calls are checked in rpc.ts).
        const pageSize = Math.min(100, Math.max(1, Math.trunc(q.pageSize ?? 24) || 24));
        const rows = await publicFiltered(q);
        if (q.sort === "tier") {
          const rank = new Map((await tiersList()).map((t) => [t.id, t.sortOrder]));
          rows.sort(
            (a, b) =>
              (rank.get(a.tierId ?? "") ?? 99) - (rank.get(b.tierId ?? "") ?? 99) ||
              (b.amountPaise ?? 0) - (a.amountPaise ?? 0) ||
              byNewest(a, b),
          );
        }
        const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
        const page = Math.min(Math.max(1, Math.trunc(q.page ?? 1) || 1), pageCount);
        return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize, pageCount };
      },
      async publicTierCounts(q = {}) {
        const counts: Record<string, number> = {};
        for (const d of await publicFiltered(q)) {
          const k = d.tierId ?? "private";
          counts[k] = (counts[k] ?? 0) + 1;
        }
        return counts;
      },
      async publicTopByTier(perTier) {
        const out: Record<string, PublicDonation[]> = {};
        const sorted = (await publicAll())
          .filter((d) => d.tierId && d.amountPaise !== null)
          .sort((a, b) => (b.amountPaise ?? 0) - (a.amountPaise ?? 0) || byNewest(a, b));
        for (const d of sorted) {
          const list = (out[d.tierId as string] ??= []);
          if (list.length < perTier) list.push(d);
        }
        return out;
      },
      async publicFinancialYears() {
        return [...new Set((await publicAll()).filter((d) => !d.legacy).map((d) => d.fy))].sort().reverse();
      },
      async list(f: AdminDonationFilter = {}) {
        const rows = await selectAll((a, b) => {
          let q = db.from("donations").select("*").order("donated_at", { ascending: false });
          if (f.status) q = q.eq("status", f.status);
          if (f.source) q = q.eq("source", f.source);
          if (f.fundId) q = q.eq("fund_id", f.fundId);
          return q.range(a, b);
        });
        return rows
          .map(toDonation)
          .filter(
            (d) =>
              (!f.fy || fyLabel(new Date(d.donatedAt)) === f.fy) &&
              matchesSearch(f.search, [d.donorName, d.donorVillage, d.donorFatherName, d.donorNameEn, d.donorVillageEn, d.receiptNo, d.paymentRef, d.donorMobile]),
          );
      },
      get: getDonation,
      async getReceipt(id) {
        const d = await getDonation(id);
        if (!d) return null;
        // A receipt link is shared over WhatsApp/SMS: leave out contact details and PAN.
        return { ...d, donorMobile: d.donorMobile.replace(/\d(?=\d{2})/g, "•"), donorEmail: undefined, donorPan: undefined };
      },
      async create(input) {
        assertPaise(input.amountPaise);
        const status = input.source === "online" ? "created" : "pending";
        const row = check<Row>(
          await db.from("donations").insert({
            fund_id: input.fundId, amount_paise: input.amountPaise, donor_name: input.donorName,
            donor_father_name: input.donorFatherName, donor_village: input.donorVillage, donor_gotra: input.donorGotra || null,
            donor_mobile: input.donorMobile, donor_email: input.donorEmail || null, donor_pan: input.donorPan || null,
            display: input.display, source: input.source, status, payment_ref: input.paymentRef || null,
            donated_at: input.donatedAt ?? new Date().toISOString(),
          }).select("*").single(),
        );
        // Cash, cheque and legacy entries are recorded by the office: verified at once, with a receipt.
        if (input.source === "cash" || input.source === "cheque" || input.source === "legacy") {
          return repos.donations.verify(row.id, input.paymentRef);
        }
        return toDonation(row);
      },
      async verify(id, paymentRef) {
        return toDonation(check(await db.rpc("verify_donation", { p_id: id, p_payment_ref: paymentRef ?? null }).single()) as Row);
      },
      async markFailed(id) {
        const row = check(await db.from("donations").update({ status: "failed" }).eq("id", id).eq("status", "created").select("*").maybeSingle());
        if (!row) {
          const d = await getDonation(id);
          if (!d) throw new Error(`Donation ${id} not found`);
          if (d.status === "failed") return d;
          throw new InputError(`Cannot fail a ${d.status} donation`);
        }
        return toDonation(row);
      },
      async checkReceipt(receiptNo) {
        const no = receiptNo.trim().toUpperCase();
        if (!/^[A-Z0-9-]{2,12}\/\d{4}-\d{2}\/\d{1,6}$|^LIST-\d{1,6}$/.test(no)) return null;
        const r = check<Row | null>(await db.from("donations").select("*").eq("receipt_no", no).maybeSingle());
        if (!r || (r.status !== "verified" && r.status !== "void")) return null;
        const d = toDonation(r);
        const anonymous = d.display === "anonymous";
        return {
          receiptNo: no, status: d.status as "verified" | "void", donatedAt: d.donatedAt, fundId: d.fundId,
          donorName: anonymous ? null : d.donorName, donorNameEn: anonymous ? null : (d.donorNameEn ?? null),
          amountPaise: d.display === "full" ? d.amountPaise : null, legacy: !!d.isLegacy,
        };
      },
      async setEnglish(id, names) {
        const clean = (v: string | undefined, what: string) => {
          const t = (v ?? "").trim().replace(/\s+/g, " ");
          if (t.length > 120) throw new InputError(`${what} is too long (120 characters at most)`);
          if (/[\u0900-\u097F]/.test(t)) throw new InputError(`${what} should be in English letters`);
          return t || null;
        };
        const row = check(
          await db.from("donations")
            .update({ donor_name_en: clean(names.nameEn, "English name"), donor_village_en: clean(names.villageEn, "English village") })
            .eq("id", id).select("*").maybeSingle(),
        );
        if (!row) throw new Error(`Donation ${id} not found`);
        return toDonation(row);
      },
      async setDisplay(id, display) {
        const row = check(await db.from("donations").update({ display: donationDisplaySchema.parse(display) }).eq("id", id).select("*").maybeSingle());
        if (!row) throw new Error(`Donation ${id} not found`);
        return toDonation(row);
      },
      async void(id, reason) {
        if (!reason?.trim()) throw new InputError("A reason is required to void a donation");
        const row = check(await db.from("donations").update({ status: "void", void_reason: reason.trim() }).eq("id", id).select("*").maybeSingle());
        if (!row) throw new Error(`Donation ${id} not found`);
        return toDonation(row);
      },
      async totalsByFund(now = new Date()) {
        const today = istDateKey(now);
        const { year, month } = istParts(now);
        const funds = check(await db.from("funds").select("*").order("sort_order")).map(toFund);
        const totals = new Map<string, FundTotals>(funds.map((f) => [f.id, { fundId: f.id, todayPaise: 0, monthPaise: 0, allTimePaise: 0 }]));
        const rows = await selectAll((a, b) => db.from("donations").select("fund_id, amount_paise, donated_at").eq("status", "verified").range(a, b));
        for (const r of rows) {
          const t = totals.get(r.fund_id);
          if (!t) continue;
          const amount = Number(r.amount_paise);
          const at = new Date(r.donated_at);
          const p = istParts(at);
          t.allTimePaise += amount;
          if (p.year === year && p.month === month) t.monthPaise += amount;
          if (istDateKey(at) === today) t.todayPaise += amount;
        }
        return [...totals.values()];
      },
      async pendingCount() {
        const { count, error } = await db.from("donations").select("id", { count: "exact", head: true }).eq("status", "pending");
        if (error) throw new Error(error.message);
        return count ?? 0;
      },
      async messages(id) {
        return check(await db.from("notifications").select("*").eq("donation_id", id).order("created_at", { ascending: false })).map(toMessage);
      },
    },

    funds: {
      list: fundsActive,
      async listAll() {
        return check(await db.from("funds").select("*").order("sort_order")).map(toFund);
      },
      async create(input) {
        return toFund(check(await db.from("funds").insert(fromFund(input)).select("*").single()));
      },
      async update(id, input) {
        return toFund(check(await db.from("funds").update(fromFund(input)).eq("id", id).select("*").single()));
      },
    },

    tiers: {
      list: tiersList,
      async create(input) {
        return toTier(check(await db.from("tiers").insert(fromTier(input)).select("*").single()));
      },
      async update(id, input) {
        return toTier(check(await db.from("tiers").update(fromTier(input)).eq("id", id).select("*").single()));
      },
      async remove(id) {
        check(await db.from("tiers").delete().eq("id", id));
      },
    },

    members: {
      async listPublic(q = {}) {
        return check(await db.from("members").select("*").eq("consent_display", true))
          // Blanked before the search, so a hidden name can't be found by typing it.
          .map((r) => publicPerson({ ...toMember(r), cardCode: undefined, email: undefined }))
          .filter((m) => (!q.memberType || m.memberType === q.memberType) && matchesSearch(q.search, [m.name, m.nameHi, m.village, m.gotra, m.fatherName]))
          .sort((a, b) => Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name));
      },
      async list() {
        return check(await db.from("members").select("*").order("name")).map(toMember);
      },
      async create(input) {
        return toMember(check(await db.from("members").insert(fromMember(input)).select("*").single()));
      },
      async update(id, input) {
        return toMember(check(await db.from("members").update(fromMember(input)).eq("id", id).select("*").single()));
      },
      async remove(id) {
        check(await db.from("members").delete().eq("id", id));
      },
    },

    committee: {
      listPublic: committeePublic,
      async list() {
        return check(await db.from("committee").select("*").order("post_rank")).map(toCommittee);
      },
      async create(input) {
        return toCommittee(check(await db.from("committee").insert(fromCommittee(input)).select("*").single()));
      },
      async update(id, input) {
        return toCommittee(check(await db.from("committee").update(fromCommittee(input)).eq("id", id).select("*").single()));
      },
      async remove(id) {
        check(await db.from("committee").delete().eq("id", id));
      },
    },

    bookings: {
      async publicCalendar(from, to) {
        // A guest-room booking never marks the hall as taken.
        const [settings, slots] = await Promise.all([
          db.from("booking_settings").select("request_hold_hours").eq("id", 1).single(),
          db.rpc("public_hall_slots", { p_from: from, p_to: to }),
        ]);
        return {
          holdHours: check<Row>(settings).request_hold_hours,
          days: (check(slots) as Row[]).map((r) => ({
            date: r.date, slot: r.slot, hall: r.hall ?? null, status: r.status,
            holdUntil: r.hold_until ? new Date(r.hold_until).toISOString() : null,
          })),
        };
      },
      async publicRooms(from, to) {
        const [settings, stays] = await Promise.all([
          db.from("booking_settings").select("rooms_total, request_hold_hours").eq("id", 1).single(),
          db.rpc("room_stays", { p_from: from, p_to: to }),
        ]);
        const s = check<Row>(settings);
        return { total: s.rooms_total, holdHours: s.request_hold_hours, nights: bookedByNight(check(stays) as RoomStay[], from, to) };
      },
      async createEnquiry(input) {
        return toBooking(
          check(
            await db.from("bookings").insert({
              date: input.date, slot: input.slot, hall: hallFor(input), status: "enquiry", name: input.name, mobile: input.mobile,
              event_type: input.eventType, guests: input.guests, message: input.message, ...staysFor(input),
            }).select("*").single(),
          ),
        );
      },
      async hold(input) {
        const b = toBooking(
          check(
            await db.rpc("hold_booking", {
              p: {
                date: input.date, slot: input.slot, hall: hallFor(input), name: input.name, mobile: input.mobile,
                event_type: input.eventType, guests: input.guests, message: input.message, ...staysFor(input),
              },
            }).single(),
          ) as Row,
        );
        return { token: b.payToken!, until: b.holdExpiresAt! };
      },
      async list() {
        return (await selectAll((a, b) => db.from("bookings").select("*, booking_payments(*)").order("date").order("id").range(a, b))).map(toBooking);
      },
      async createAdmin(input) {
        return toBooking(
          check(
            await db.from("bookings").insert({
              date: input.date, slot: input.slot, hall: hallFor(input), status: input.status, name: input.name, mobile: input.mobile,
              event_type: input.eventType, guests: input.guests, message: input.message, ...staysFor(input),
              admin_note: input.adminNote ?? "", amount_paise: input.amountPaise ?? null, advance_paise: input.advancePaise ?? null,
            }).select("*").single(),
          ),
        );
      },
      async setStatus(id, status) {
        return toBooking(check(await db.from("bookings").update({ status }).eq("id", id).select("*").single()));
      },
      async updateDetails(id, p) {
        const patch: Row = {};
        if (p.date !== undefined) patch.date = p.date;
        if (p.slot !== undefined) patch.slot = p.slot;
        if (p.hall !== undefined) patch.hall = p.hall;
        if (p.rooms !== undefined) patch.rooms = p.rooms;
        if (p.nights !== undefined) patch.nights = p.nights;
        if (p.adminNote !== undefined) patch.admin_note = p.adminNote;
        if (p.amountPaise !== undefined) patch.amount_paise = p.amountPaise;
        if (p.advancePaise !== undefined) patch.advance_paise = p.advancePaise;
        return toBooking(check(await db.from("bookings").update(patch).eq("id", id).select("*").single()));
      },
      async remove(id) {
        const res = await db.from("bookings").delete().eq("id", id);
        // booking_payments keeps its booking (on delete restrict).
        if (res.error?.code === "23503") throw new InputError("A payment was reported for this booking, so it cannot be deleted. Cancel it instead.");
        check(res);
      },
      async newEnquiryCount() {
        // Waiting for the office's call: plain enquiries, and live holds whose rent is not agreed yet.
        const { count, error } = await db.from("bookings").select("id", { count: "exact", head: true })
          .or(`status.eq.enquiry,and(status.eq.tentative,advance_due_paise.is.null,hold_expires_at.gt.${new Date().toISOString()})`);
        if (error) throw new Error(error.message);
        return count ?? 0;
      },
      async messages(id) {
        return check(await db.from("notifications").select("*").eq("booking_id", id).order("created_at", { ascending: false })).map(toMessage);
      },
      async getRates() {
        return toRates(check(await db.from("booking_settings").select("*").eq("id", 1).single()));
      },
      async setRates(r) {
        return toRates(
          check(
            await db.from("booking_settings").update({
              rooms_total: r.roomsTotal, hall_full_paise: r.hallFullPaise, hall_half_paise: r.hallHalfPaise,
              room_night_paise: r.roomNightPaise, advance_percent: r.advancePercent,
              request_hold_hours: r.requestHoldHours, pay_hold_hours: r.payHoldHours, updated_at: new Date().toISOString(),
            }).eq("id", 1).select("*").single(),
          ),
        );
      },
      async askAdvance(id, amountPaise, duePaise) {
        assertPaise(amountPaise);
        assertPaise(duePaise);
        return toBooking(check(await db.rpc("ask_booking_advance", { p_id: id, p_amount: amountPaise, p_due: duePaise }).single()) as Row);
      },
      async extendHold(id) {
        return toBooking(check(await db.rpc("extend_booking_hold", { p_id: id }).single()) as Row);
      },
      async verifyPayment(id, actor) {
        return toPayment(check(await db.rpc("verify_booking_payment", { p_id: id, p_actor: actor }).single()) as Row);
      },
      async rejectPayment(id, actor, reason) {
        return toPayment(check(await db.rpc("reject_booking_payment", { p_id: id, p_actor: actor, p_reason: reason }).single()) as Row);
      },
      async pendingPaymentCount() {
        const { count, error } = await db.from("booking_payments").select("id", { count: "exact", head: true }).eq("status", "pending");
        if (error) throw new Error(error.message);
        return count ?? 0;
      },
      async payView(token) {
        if (!PAY_TOKEN_RE.test(token)) return null;
        const row = check<Row | null>(await db.from("bookings").select("*, booking_payments(*)").eq("pay_token", token).maybeSingle());
        if (!row) return null;
        const b = toBooking(row);
        const problem = check<string | null>(await db.rpc("booking_problem_by_id", { p_id: b.id }));
        const last = b.payments?.[0];
        return {
          name: b.name, date: b.date, slot: b.slot, hall: b.hall, eventType: b.eventType, rooms: b.rooms ?? null, nights: b.nights ?? null,
          status: b.status, amountPaise: b.amountPaise ?? null, advanceDuePaise: b.advanceDuePaise ?? 0, advancePaise: b.advancePaise ?? 0,
          held: isHeld(b), holdUntil: holdDeadline(b),
          available: problem === null,
          lastPayment: last ? { status: last.status, paymentRef: last.paymentRef, amountPaise: last.amountPaise } : null,
        };
      },
      async submitPayment(token, utr) {
        if (!PAY_TOKEN_RE.test(token)) throw new InputError("BOOKING_CLOSED");
        return toPayment(check(await db.rpc("submit_booking_payment", { p_token: token, p_ref: utr }).single()) as Row);
      },
      async releaseHold(token) {
        if (!PAY_TOKEN_RE.test(token)) throw new InputError("BOOKING_CLOSED");
        check(await db.rpc("release_booking_hold", { p_token: token }).single());
      },
    },

    trust: {
      get: trustGet,
      async update(patch) {
        if (patch.upiId !== undefined && patch.upiId.trim() !== "" && !UPI_ID_RE.test(patch.upiId.trim())) {
          throw new InputError("UPI ID must look like name@bank, e.g. jatbhawan@sbi.");
        }
        if (patch.upiId !== undefined) patch = { ...patch, upiId: patch.upiId.trim() };
        if (patch.mapUrl !== undefined) patch = { ...patch, mapUrl: patch.mapUrl.trim() };
        if (patch.mapUrl && !/^https:\/\/\S{1,490}$/.test(patch.mapUrl)) throw new InputError("The map link must start with https://");
        return toTrust(check(await db.from("trust_settings").update(fromTrust(patch)).eq("id", 1).select("*").single()));
      },
    },

    content: {
      async overrides(locale) {
        const rows = check(await db.from("site_content").select("key, value").eq("locale", locale));
        return Object.fromEntries(rows.map((r: Row) => [r.key, r.value]));
      },
      async listAll() {
        return check(await db.from("site_content").select("*").order("key")).map(
          (r: Row): ContentOverride => ({ locale: r.locale, key: r.key, value: r.value, updatedAt: r.updated_at }),
        );
      },
      async set(locale, key, value) {
        if (value.trim() === "") {
          check(await db.from("site_content").delete().eq("locale", locale).eq("key", key));
        } else {
          check(await db.from("site_content").upsert({ locale, key, value, updated_at: new Date().toISOString() }));
        }
      },
    },

    photos: {
      async listPublic() {
        return check(await db.from("photos").select("*").eq("visible", true).order("sort_order")).map(toPhoto);
      },
      async listAll() {
        return check(await db.from("photos").select("*").order("sort_order")).map(toPhoto);
      },
      async create(id, input) {
        return toPhoto(check(await db.from("photos").insert({ id, ...fromPhoto(input) }).select("*").single()));
      },
      async update(id, input) {
        return toPhoto(check(await db.from("photos").update(fromPhoto(input)).eq("id", id).select("*").single()));
      },
      async remove(id) {
        check(await db.from("photos").delete().eq("id", id));
      },
    },

    invitations: {
      async getPublic(slug) {
        if (!isInviteSlug(slug)) return null;
        const row = check(await db.from("invitations").select("*").eq("slug", slug).eq("is_published", true).maybeSingle());
        return row ? toInvitation(row) : null;
      },
      async list() {
        return check(await db.from("invitations").select("*").order("event_at", { ascending: false })).map(toInvitation);
      },
      async save(id, input) {
        const parsed = invitationInputSchema.safeParse(input);
        if (!parsed.success) throw new InputError(`Check the ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
        const v = parsed.data;
        const row = {
          slug: v.slug, title_hi: v.titleHi, title_en: v.titleEn, body_hi: v.bodyHi, body_en: v.bodyEn, event_at: v.eventAt,
          venue_hi: v.venueHi, venue_en: v.venueEn, map_url: v.mapUrl ?? null, cover_src: v.cover ?? null,
          is_published: v.isPublished, updated_at: new Date().toISOString(),
        };
        const res = id
          ? await db.from("invitations").update(row).eq("id", id).select("*").single()
          : await db.from("invitations").insert(row).select("*").single();
        if (res.error?.code === "23505") throw new InputError(`The web address "${v.slug}" is already used by another invitation`);
        return toInvitation(check(res));
      },
      async remove(id) {
        check(await db.from("invitations").delete().eq("id", id));
      },
    },

    news: {
      async listPublic(limit) {
        let q = db.from("news").select("*").eq("is_published", true).order("news_date", { ascending: false }).order("created_at", { ascending: false });
        if (limit) q = q.limit(limit);
        return check(await q).map(toPublicNews);
      },
      async getPublic(slug) {
        if (!isInviteSlug(slug)) return null;
        const row = check(await db.from("news").select("*").eq("slug", slug).eq("is_published", true).maybeSingle());
        return row ? toPublicNews(row) : null;
      },
      async list() {
        return check(await db.from("news").select("*").order("news_date", { ascending: false }).order("created_at", { ascending: false })).map(toNews);
      },
      async save(id, input) {
        const parsed = newsInputSchema.safeParse(input);
        if (!parsed.success) throw new InputError(`Check the ${[...new Set(parsed.error.issues.map((i) => i.path[0]))].join(", ")}`);
        const v = parsed.data;
        const row = {
          kind: v.kind, title_hi: v.titleHi, title_en: v.titleEn, body_hi: v.bodyHi, body_en: v.bodyEn,
          author: v.author, show_author: v.showAuthor, cover_src: v.cover ?? null, images: v.images, news_date: v.date,
          is_published: v.isPublished, updated_at: new Date().toISOString(),
        };
        // No address given: a new post gets one from its English title, or its date; an edited post keeps its own.
        const auto = slugify(v.titleEn).slice(0, 50).replace(/-+$/, "");
        const base = v.slug || (auto.length >= 3 ? auto : `${v.kind}-${v.date}`);
        const write = (slug: string) =>
          id
            ? db.from("news").update({ ...row, ...(v.slug ? { slug } : {}) }).eq("id", id).select("*").single()
            : db.from("news").insert({ ...row, slug }).select("*").single();
        let res = await write(base);
        if (res.error?.code === "23505" && !v.slug) res = await write(`${base}-${crypto.randomUUID().slice(0, 6)}`);
        if (res.error?.code === "23505") throw new InputError(`The web address "${v.slug}" is already used by another post`);
        return toNews(check(res));
      },
      async remove(id) {
        check(await db.from("news").delete().eq("id", id));
      },
    },

    admin: {
      async sampleCounts() {
        const count = async (table: string) => {
          const { count: n, error } = await db.from(table).select("id", { count: "exact", head: true }).eq("is_sample", true);
          if (error) throw new Error(error.message);
          return n ?? 0;
        };
        const [donations, members, committee, bookings] = await Promise.all(["donations", "members", "committee", "bookings"].map(count));
        return { donations, members, committee, bookings };
      },
      async removeSampleData() {
        return check(await db.rpc("remove_sample_data").single()) as { donations: number; members: number; committee: number; bookings: number };
      },
      async recentMessages(limit) {
        return check(await db.from("notifications").select("*").order("created_at", { ascending: false }).limit(limit)).map(toMessage);
      },
    },

    membership: {
      async plansPublic() {
        return check(await db.from("membership_plans").select("*").eq("active", true).order("sort_order")).map(toPlan);
      },
      async plans() {
        return check(await db.from("membership_plans").select("*").order("sort_order")).map(toPlan);
      },
      async savePlan(id, input) {
        assertPaise(input.feePaise);
        const row = fromPlan(input);
        return toPlan(check(id
          ? await db.from("membership_plans").update(row).eq("id", id).select("*").single()
          : await db.from("membership_plans").insert(row).select("*").single()));
      },
      async apply(input) {
        const plan = check<Row | null>(await db.from("membership_plans").select("*").eq("id", input.planId).eq("active", true).maybeSingle());
        if (!plan) throw new InputError("This membership plan is not open.");
        const fee = Number(plan.fee_paise);
        const trust = check<Row>(await db.from("trust_settings").select("upi_manual").eq("id", 1).single());
        // A paid plan needs proof of payment while online payment is not live.
        const ref = input.paymentRef?.trim() || null;
        if (fee > 0 && trust.upi_manual && !ref) throw new InputError("Enter the 12-digit UTR of the fee payment.");
        const row = check<Row>(await db.from("membership_applications").insert({
          plan_id: plan.id, name: input.name, name_hi: input.nameHi || null, father_name: input.fatherName,
          gotra: input.gotra, village: input.village, address: input.address, dob: input.dob || null,
          mobile: input.mobile, email: input.email || null, photo_path: input.photoPath || null,
          proposer_name: input.proposerName, consent_display: input.consentDisplay, fee_paise: fee,
          payment_source: fee === 0 ? "none" : ref ? "upi_manual" : "cash", payment_ref: ref,
        }).select("id").single());
        return { id: row.id as string };
      },
      async applications(status) {
        let q = db.from("membership_applications").select("*").order("created_at", { ascending: false }).limit(500);
        if (status) q = q.eq("status", status);
        return check(await q).map(toApplication);
      },
      async photoUrl(path) {
        if (!/^[a-z0-9/_.-]+$/i.test(path)) return null;
        const { data } = await db.storage.from("applications").createSignedUrl(path, 600);
        return data?.signedUrl ?? null;
      },
      async approve(id, actor) {
        const a = check<Row | null>(await db.from("membership_applications").select("*").eq("id", id).maybeSingle());
        if (!a) throw new InputError("Application not found");
        // Publish the photo (private → public "site" bucket) only once approved.
        let photo: string | null = null;
        if (a.status === "pending_approval" && a.photo_path) {
          const file = await db.storage.from("applications").download(a.photo_path);
          if (file.data) {
            const ext = a.photo_path.split(".").pop();
            const dest = `members/${id}.${ext}`;
            const site = db.storage.from("site");
            const up = await site.upload(dest, file.data, { contentType: file.data.type || "image/jpeg", upsert: true, cacheControl: "31536000" });
            if (!up.error) photo = site.getPublicUrl(dest).data.publicUrl;
          }
        }
        return toMember(check(await db.rpc("approve_application", { p_id: id, p_actor: actor, p_photo: photo }).single()) as Row);
      },
      async reject(id, actor, reason) {
        return toApplication(check(await db.rpc("reject_application", { p_id: id, p_actor: actor, p_reason: reason }).single()) as Row);
      },
      async messages(memberId) {
        return check(await db.from("notifications").select("*").eq("member_id", memberId).order("created_at", { ascending: false })).map(toMessage);
      },
      async pendingCount() {
        const { count, error } = await db.from("membership_applications").select("id", { count: "exact", head: true }).eq("status", "pending_approval");
        if (error) throw new Error(error.message);
        return count ?? 0;
      },
      async card(code) {
        if (!/^[0-9a-f]{12,32}$/.test(code)) return null;
        const r = check<Row | null>(await db.from("members").select("*").eq("card_code", code).maybeSingle());
        if (!r || !r.member_no) return null;
        const card: MemberCard = {
          memberNo: r.member_no, name: r.name, nameHi: undef(r.name_hi), fatherName: r.father_name, village: r.village,
          gotra: r.gotra, memberType: r.member_type, photo: undef(r.photo), validTill: undef(r.valid_till),
          active: !r.valid_till || r.valid_till >= istDateKey(new Date()),
        };
        return card;
      },
    },

    // Server code never subscribes; the browser repos implement the live feed.
    subscribe: () => () => {},
  };
  return repos;
}
