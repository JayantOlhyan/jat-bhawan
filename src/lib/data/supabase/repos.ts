import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fyLabel, istDateKey, istParts } from "../../fy";
import { assertPaise } from "../../money";
import { DUPLICATE_UTR, UTR_PATTERN } from "../../upi";
import { matchesSearch } from "../../search";
import { PRIVATE_BUCKET, PUBLIC_BUCKET, publicUrl } from "../../supabase/env";
import { quoteFor, QuoteError } from "../pricing";
import {
  BookingConflictError,
  type AdminRepo,
  type BookingsRepo,
  type CommitteeRepo,
  type ContentRepo,
  type DonationsRepo,
  type FundTotals,
  type MembershipRepo,
  type MembersRepo,
  type NewDonationInput,
  type PublicDonationQuery,
  type Repos,
  type ResourcesRepo,
} from "../repos";
import { tierFor } from "../../tiers";
import type {
  AdminRole,
  AdminUser,
  Booking,
  CommitteePost,
  Donation,
  Fund,
  Invitation,
  Member,
  MembershipApplication,
  MembershipPlan,
  PublicDonation,
  Rate,
  Resource,
  Tier,
  TrustSettings,
} from "../types";

/** Thrown when the caller lacks the role for a method. The gateway turns it into a 403-style error. */
export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

const RANK: Record<AdminRole, number> = { viewer: 1, approver: 2, super: 3 };

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? undefined : String(v));
const n = (v: unknown) => Number(v ?? 0);
const or = <T,>(v: T | null | undefined) => (v === null ? undefined : v);

/** Unwraps a Supabase result. `.maybeSingle()` callers still null-check the value. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function check<T>(res: { data: T; error: { message: string; code?: string } | null }): NonNullable<T> extends never ? any : any {
  if (res.error) {
    if (res.error.message.includes("BOOKING_CONFLICT")) throw new BookingConflictError();
    throw new Error(res.error.message);
  }
  return res.data;
}

// ───────── row mappers ─────────

const toDonation = (r: Row): Donation => ({
  id: String(r.id), fundId: String(r.fund_id), amountPaise: n(r.amount_paise),
  donorName: String(r.donor_name), donorFatherName: String(r.donor_father_name ?? ""), donorVillage: String(r.donor_village ?? ""),
  donorGotra: s(r.donor_gotra), donorMobile: String(r.donor_mobile ?? ""), donorEmail: s(r.donor_email),
  display: r.display as Donation["display"], source: r.source as Donation["source"],
  status: (r.status === "refunded" ? "void" : r.status) as Donation["status"],
  receiptNo: s(r.receipt_no), paymentRef: s(r.payment_ref), voidReason: s(r.void_reason),
  donatedAt: String(r.donated_at), verifiedAt: s(r.verified_at),
});

const toFund = (r: Row): Fund => ({ id: String(r.id), slug: String(r.slug), nameHi: String(r.name_hi), nameEn: String(r.name_en), sortOrder: n(r.sort_order) });
const toTier = (r: Row): Tier => ({ id: String(r.id), nameHi: String(r.name_hi), nameEn: String(r.name_en), minAmountPaise: n(r.min_amount_paise), sortOrder: n(r.sort_order) });

const toMember = (r: Row): Member => ({
  id: String(r.id), memberNo: s(r.member_no), name: String(r.name), nameHi: s(r.name_hi), fatherName: String(r.father_name ?? ""),
  gotra: String(r.gotra ?? ""), village: String(r.village ?? ""), memberType: r.member_type as Member["memberType"],
  photo: publicUrl(s(r.photo_path)), phone: s(r.phone), phonePublic: Boolean(r.phone_public ?? false),
  consentDisplay: Boolean(r.consent_display ?? true), email: s(r.email), validTill: s(r.valid_till), cardCode: s(r.card_code),
  isActive: r.is_active === undefined ? true : Boolean(r.is_active),
});

const toCommittee = (r: Row): CommitteePost => ({
  id: String(r.id), postHi: String(r.post_hi), postEn: String(r.post_en), postRank: n(r.post_rank), name: String(r.name), nameHi: s(r.name_hi),
  fatherName: String(r.father_name ?? ""), photo: publicUrl(s(r.photo_path)), termLabel: String(r.term_label ?? ""), phone: s(r.phone),
  phonePublic: Boolean(r.phone_public ?? false),
});

const toBooking = (r: Row): Booking => ({
  id: String(r.id), bookingNo: s(r.booking_no), resourceId: s(r.resource_id), date: String(r.date_from), dateTo: String(r.date_to),
  slot: r.slot as Booking["slot"], units: n(r.units), status: r.status as Booking["status"], name: String(r.name), mobile: String(r.mobile),
  email: s(r.email), eventType: String(r.event_type ?? ""), guests: n(r.guests), message: String(r.message ?? ""), adminNote: s(r.admin_note),
  totalPaise: n(r.total_paise), advancePaise: n(r.advance_paise), holdExpiresAt: s(r.hold_expires_at), createdAt: String(r.created_at ?? ""),
});

const toResource = (r: Row, photos: string[] = []): Resource => ({
  id: String(r.id), kind: r.kind as Resource["kind"], slug: String(r.slug), nameHi: String(r.name_hi), nameEn: String(r.name_en),
  descriptionHi: s(r.description_hi), descriptionEn: s(r.description_en), capacity: r.capacity === null ? undefined : n(r.capacity),
  units: n(r.units), facilitiesHi: (r.facilities_hi as string[]) ?? [], facilitiesEn: (r.facilities_en as string[]) ?? [],
  rulesHi: s(r.rules_hi), rulesEn: s(r.rules_en), isActive: Boolean(r.is_active), sortOrder: n(r.sort_order), photos,
});

const toRate = (r: Row): Rate => ({
  id: String(r.id), resourceId: String(r.resource_id), slot: r.slot as Rate["slot"], amountPaise: n(r.amount_paise),
  advancePercent: n(r.advance_percent), depositPaise: n(r.deposit_paise), validFrom: s(r.valid_from), validTo: s(r.valid_to),
  labelHi: s(r.label_hi), labelEn: s(r.label_en),
});

const toPlan = (r: Row): MembershipPlan => ({
  id: String(r.id), memberType: r.member_type as MembershipPlan["memberType"], nameHi: String(r.name_hi), nameEn: String(r.name_en),
  feePaise: n(r.fee_paise), validityMonths: r.validity_months === null ? null : n(r.validity_months), isActive: Boolean(r.is_active), sortOrder: n(r.sort_order),
});

const toApplication = (r: Row): MembershipApplication => ({
  id: String(r.id), planId: String(r.plan_id), status: r.status as MembershipApplication["status"], name: String(r.name), nameHi: s(r.name_hi),
  fatherName: String(r.father_name), gotra: s(r.gotra), village: String(r.village), dob: s(r.dob), address: s(r.address), phone: String(r.phone),
  email: s(r.email), photo: s(r.photo_path), proposerName: s(r.proposer_name), consentDisplay: Boolean(r.consent_display),
  decidedBy: s(r.decided_by), decidedAt: s(r.decided_at), rejectReason: s(r.reject_reason), memberId: s(r.member_id), createdAt: String(r.created_at),
});

const toInvitation = (r: Row): Invitation => ({
  id: String(r.id), slug: String(r.slug), titleHi: String(r.title_hi), titleEn: String(r.title_en), bodyHi: String(r.body_hi ?? ""),
  bodyEn: String(r.body_en ?? ""), eventAt: String(r.event_at), venueHi: String(r.venue_hi ?? ""), venueEn: String(r.venue_en ?? ""),
  mapUrl: s(r.map_url), cover: publicUrl(s(r.cover_path)), isPublished: Boolean(r.is_published),
});

const toTrust = (r: Row): TrustSettings => ({
  nameHi: String(r.name_hi ?? ""), nameEn: String(r.name_en ?? ""), regNo: String(r.reg_no ?? ""), addressHi: String(r.address_hi ?? ""),
  addressEn: String(r.address_en ?? ""), has80g: Boolean(r.has_80g), reg80gNo: s(r.reg_80g_no), reg80gValidTill: s(r.reg_80g_valid_till),
  receiptPrefix: String(r.receipt_prefix ?? "JBN"), phone: String(r.phone ?? ""), email: String(r.email ?? ""), pan: s(r.pan),
  upiId: s(r.upi_id), gatewayMode: (r.gateway_mode as TrustSettings["gatewayMode"]) ?? "upi_manual", bookingHoldMinutes: n(r.booking_hold_minutes ?? 15),
});

/** Storage paths stay paths in the DB; the app shows URLs. Accepts either on the way in. */
const pathOf = (urlOrPath: string | undefined): string | null => {
  if (!urlOrPath) return null;
  const marker = `/object/public/${PUBLIC_BUCKET}/`;
  const i = urlOrPath.indexOf(marker);
  return i >= 0 ? urlOrPath.slice(i + marker.length) : urlOrPath;
};

// ───────── factory ─────────

export function createSupabaseRepos(sb: SupabaseClient, actor: AdminUser | null): Repos {
  const need = (role: AdminRole) => {
    if (!actor || RANK[actor.role] < RANK[role]) throw new ForbiddenError();
    return actor;
  };

  let tierCache: Tier[] | null = null;
  const loadTiers = async (): Promise<Tier[]> => (tierCache ??= check(await sb.from("tiers").select("*").order("sort_order")).map(toTier));

  const publicAll = async (): Promise<PublicDonation[]> => {
    const tiers = await loadTiers();
    const rows = check(await sb.from("public_donations").select("*").order("donated_at", { ascending: false }));
    return rows.map((r: Row) => {
      const amount = r.amount_paise === null ? null : n(r.amount_paise);
      return {
        id: String(r.id), fundId: String(r.fund_id), amountPaise: amount, donorName: (r.donor_name as string) ?? null,
        donorFatherName: (r.donor_father_name as string) ?? null, donorVillage: (r.donor_village as string) ?? null,
        anonymous: Boolean(r.anonymous), tierId: amount === null ? null : (tierFor(amount, tiers)?.id ?? null),
        donatedAt: String(r.donated_at), fy: String(r.fy),
      };
    });
  };

  const filterPublic = (rows: PublicDonation[], q: Omit<PublicDonationQuery, "page" | "pageSize" | "sort">) =>
    rows.filter(
      (d) =>
        (!q.fundId || d.fundId === q.fundId) &&
        (!q.fy || d.fy === q.fy) &&
        (!q.tierId || (q.tierId === "private" ? d.tierId === null : d.tierId === q.tierId)) &&
        matchesSearch(q.search, [d.donorName, d.donorVillage, d.donorFatherName]),
    );

  const donationSelect = "*, payments(razorpay_payment_id, utr_or_cheque_no)";
  const withRef = (r: Row): Donation => {
    const p = (r.payments ?? {}) as Row;
    return toDonation({ ...r, payment_ref: p.razorpay_payment_id ?? p.utr_or_cheque_no ?? null });
  };

  const donations: DonationsRepo = {
    async latestPublic(limit) { return (await publicAll()).slice(0, limit); },
    async listPublic(q) {
      const pageSize = q.pageSize ?? 24;
      const rows = filterPublic(await publicAll(), q);
      if (q.sort === "tier") {
        const rank = new Map((await loadTiers()).map((t) => [t.id, t.sortOrder]));
        rows.sort((a, b) => (rank.get(a.tierId ?? "") ?? 99) - (rank.get(b.tierId ?? "") ?? 99) || (b.amountPaise ?? 0) - (a.amountPaise ?? 0) || b.donatedAt.localeCompare(a.donatedAt));
      }
      const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
      const page = Math.min(Math.max(1, q.page ?? 1), pageCount);
      return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize, pageCount };
    },
    async publicTierCounts(q = {}) {
      const counts: Record<string, number> = {};
      for (const d of filterPublic(await publicAll(), q)) counts[d.tierId ?? "private"] = (counts[d.tierId ?? "private"] ?? 0) + 1;
      return counts;
    },
    async publicTopByTier(perTier) {
      const out: Record<string, PublicDonation[]> = {};
      const sorted = (await publicAll()).filter((d) => d.tierId && d.amountPaise !== null).sort((a, b) => (b.amountPaise ?? 0) - (a.amountPaise ?? 0));
      for (const d of sorted) {
        const list = (out[d.tierId as string] ??= []);
        if (list.length < perTier) list.push(d);
      }
      return out;
    },
    async publicFinancialYears() { return [...new Set((await publicAll()).map((d) => d.fy))].sort().reverse(); },

    async list(f = {}) {
      need("viewer");
      let q = sb.from("donations").select(donationSelect).order("donated_at", { ascending: false }).limit(5000);
      if (f.status) q = q.eq("status", f.status);
      if (f.source) q = q.eq("source", f.source);
      if (f.fundId) q = q.eq("fund_id", f.fundId);
      const rows: Donation[] = check(await q).map(withRef);
      return rows.filter((d) => (!f.fy || fyLabel(new Date(d.donatedAt)) === f.fy) && matchesSearch(f.search, [d.donorName, d.donorVillage, d.donorFatherName, d.receiptNo, d.paymentRef, d.donorMobile]));
    },
    /** Public callers (receipt / success page, by unguessable id) get no contact fields. */
    async get(id) {
      const r = check(await sb.from("donations").select(donationSelect).eq("id", id).maybeSingle());
      if (!r) return null;
      const d = withRef(r);
      if (actor) return d;
      if (d.status !== "verified" && d.status !== "pending") return null;
      return { ...d, donorMobile: "", donorEmail: undefined, donorPan: undefined };
    },
    async create(input: NewDonationInput) {
      assertPaise(input.amountPaise);
      const offline = input.source === "cash" || input.source === "cheque" || input.source === "legacy";
      if (offline || input.donatedAt) need("super");
      const status = input.source === "online" ? "created" : "pending";
      // One UTR = one donation. A reused UTR (typo, double submit, or someone
      // copying another's reference) is refused unless the earlier entry was voided/failed.
      if (input.source === "upi_manual") {
        const ref = (input.paymentRef ?? "").trim();
        if (!UTR_PATTERN.test(ref)) throw new Error("Enter the 12-digit UTR number.");
        const pays = check(await sb.from("payments").select("id").eq("source", "upi_manual").eq("utr_or_cheque_no", ref));
        if (pays.length) {
          const { count } = await sb.from("donations").select("id", { count: "exact", head: true })
            .in("payment_id", pays.map((p: Row) => p.id)).in("status", ["pending", "verified"]);
          if (count) throw new Error(DUPLICATE_UTR);
        }
        input = { ...input, paymentRef: ref };
      }
      const payment = input.source === "legacy" ? null : check(await sb.from("payments").insert({
        purpose: "donation", amount_paise: input.amountPaise, source: input.source, status,
        utr_or_cheque_no: input.source === "online" ? null : (input.paymentRef ?? null),
        payer_name: input.donorName, payer_mobile: input.donorMobile, payer_email: input.donorEmail ?? null,
        created_by: actor?.email ?? null,
      }).select("id").single());
      const row = check(await sb.from("donations").insert({
        payment_id: payment?.id ?? null, fund_id: input.fundId, amount_paise: input.amountPaise, donor_name: input.donorName,
        donor_father_name: input.donorFatherName, donor_village: input.donorVillage, donor_gotra: input.donorGotra ?? null,
        donor_mobile: input.donorMobile, donor_email: input.donorEmail ?? null, display: input.display, source: input.source, status,
        donated_at: input.donatedAt ?? new Date().toISOString(),
      }).select("id").single());
      // Cash / cheque entered by the office are verified (and receipted) immediately.
      if (offline) await donations.verify(row.id, input.paymentRef);
      return (await donations.get(row.id)) as Donation;
    },
    async verify(id, paymentRef) {
      need("super");
      check(await sb.rpc("verify_donation", { p_donation: id, p_ref: paymentRef ?? null }));
      return (await donations.get(id)) as Donation;
    },
    async markFailed(id) {
      need("super");
      const d = check(await sb.from("donations").update({ status: "failed" }).eq("id", id).eq("status", "created").select("payment_id").maybeSingle());
      if (!d) throw new Error("Only unpaid online donations can be marked failed.");
      if (d.payment_id) check(await sb.from("payments").update({ status: "failed" }).eq("id", d.payment_id));
      return (await donations.get(id)) as Donation;
    },
    async void(id, reason) {
      need("super");
      if (!reason.trim()) throw new Error("A reason is required to void a donation");
      const d = check(await sb.from("donations").update({ status: "void", void_reason: reason.trim() }).eq("id", id).select("payment_id").maybeSingle());
      // Keep the payment row in step so a rejected UPI entry frees its UTR for a corrected resubmission.
      if (d?.payment_id) check(await sb.from("payments").update({ status: "void" }).eq("id", d.payment_id));
      return (await donations.get(id)) as Donation;
    },
    async totalsByFund(now = new Date()) {
      need("viewer");
      const funds = check(await sb.from("funds").select("id"));
      const rows = check(await sb.from("donations").select("fund_id, amount_paise, donated_at").eq("status", "verified"));
      const today = istDateKey(now);
      const { year, month } = istParts(now);
      const totals = new Map<string, FundTotals>(funds.map((f: Row) => [String(f.id), { fundId: String(f.id), todayPaise: 0, monthPaise: 0, allTimePaise: 0 }]));
      for (const r of rows) {
        const t = totals.get(String(r.fund_id));
        if (!t) continue;
        const at = new Date(String(r.donated_at));
        const p = istParts(at);
        t.allTimePaise += n(r.amount_paise);
        if (p.year === year && p.month === month) t.monthPaise += n(r.amount_paise);
        if (istDateKey(at) === today) t.todayPaise += n(r.amount_paise);
      }
      return [...totals.values()];
    },
    async pendingCount() {
      need("viewer");
      const { count } = await sb.from("donations").select("id", { count: "exact", head: true }).eq("status", "pending");
      return count ?? 0;
    },
  };

  const memberRow = (m: Omit<Member, "id">) => ({
    name: m.name, name_hi: m.nameHi ?? null, father_name: m.fatherName, gotra: m.gotra, village: m.village, member_type: m.memberType,
    photo_path: pathOf(m.photo), phone: m.phone ?? null, phone_public: m.phonePublic, consent_display: m.consentDisplay,
    email: m.email ?? null, valid_till: m.validTill ?? null, is_active: m.isActive ?? true,
  });

  const members: MembersRepo = {
    async listPublic(q = {}) {
      let query = sb.from("public_members").select("*").order("sort_order").order("name");
      if (q.memberType) query = query.eq("member_type", q.memberType);
      return check(await query).map((r: Row) => toMember({ ...r, phone_public: r.phone !== null, consent_display: true }))
        .filter((m: Member) => matchesSearch(q.search, [m.name, m.nameHi, m.village, m.gotra, m.fatherName]));
    },
    async list() { need("viewer"); return check(await sb.from("members").select("*").order("name")).map(toMember); },
    async get(id) { need("viewer"); const r = check(await sb.from("members").select("*").eq("id", id).maybeSingle()); return r ? toMember(r) : null; },
    async create(input) {
      need("super");
      const memberNo = check(await sb.rpc("next_member_no")) as string;
      const consent = input.consentDisplay ? { consent_recorded_at: new Date().toISOString(), consent_method: "admin_entry" } : {};
      return toMember(check(await sb.from("members").insert({ ...memberRow(input), member_no: memberNo, ...consent }).select("*").single()));
    },
    async update(id, input) {
      need("super");
      return toMember(check(await sb.from("members").update(memberRow(input)).eq("id", id).select("*").single()));
    },
  };

  const currentTermId = async (): Promise<string> => {
    const t = check(await sb.from("committee_terms").select("id").eq("is_current", true).maybeSingle());
    if (t) return String(t.id);
    const year = new Date().getFullYear();
    return String(check(await sb.from("committee_terms").insert({ label: `${year}–${year + 3}`, start_year: year, is_current: true }).select("id").single()).id);
  };
  const committeeRow = (c: Omit<CommitteePost, "id">) => ({
    post_hi: c.postHi, post_en: c.postEn, post_rank: c.postRank, name: c.name, name_hi: c.nameHi ?? null, father_name: c.fatherName,
    photo_path: pathOf(c.photo), phone: c.phone ?? null, phone_public: c.phonePublic,
  });

  const committee: CommitteeRepo = {
    async listPublic() { return check(await sb.from("public_committee").select("*").eq("is_current", true).order("post_rank")).map((r: Row) => toCommittee({ ...r, phone_public: r.phone !== null })); },
    async list() {
      need("viewer");
      return check(await sb.from("committee_members").select("*, committee_terms(label)").order("post_rank"))
        .map((r: Row) => toCommittee({ ...r, term_label: (r.committee_terms as Row | null)?.label }));
    },
    async create(input) {
      need("super");
      const r = check(await sb.from("committee_members").insert({ ...committeeRow(input), term_id: await currentTermId() }).select("*").single());
      return toCommittee({ ...r, term_label: input.termLabel });
    },
    async update(id, input) {
      need("super");
      const r = check(await sb.from("committee_members").update(committeeRow(input)).eq("id", id).select("*").single());
      return toCommittee({ ...r, term_label: input.termLabel });
    },
  };

  // ───────── resources & bookings ─────────

  const photosFor = async (ids: string[]): Promise<Map<string, string[]>> => {
    const map = new Map<string, string[]>();
    if (!ids.length) return map;
    const rows = check(await sb.from("resource_media").select("resource_id, sort_order, media(path)").in("resource_id", ids).order("sort_order"));
    for (const r of rows as Row[]) {
      const path = (r.media as Row | null)?.path;
      if (!path) continue;
      const list = map.get(String(r.resource_id)) ?? [];
      list.push(publicUrl(String(path)) as string);
      map.set(String(r.resource_id), list);
    }
    return map;
  };
  const withPhotos = async (rows: Row[]) => {
    const photos = await photosFor(rows.map((r) => String(r.id)));
    return rows.map((r) => toResource(r, photos.get(String(r.id)) ?? []));
  };

  const resources: ResourcesRepo = {
    async listPublic(kind) {
      let q = sb.from("resources").select("*").eq("is_active", true).order("sort_order");
      if (kind) q = q.eq("kind", kind);
      return withPhotos(check(await q));
    },
    async getPublic(slug) {
      const r = check(await sb.from("resources").select("*").eq("slug", slug).eq("is_active", true).maybeSingle());
      return r ? (await withPhotos([r]))[0] : null;
    },
    async ratesPublic(resourceId) {
      let q = sb.from("rates").select("*");
      if (resourceId) q = q.eq("resource_id", resourceId);
      return check(await q).map(toRate);
    },
    async list() { need("viewer"); return withPhotos(check(await sb.from("resources").select("*").order("sort_order"))); },
    async save(id, input) {
      need("super");
      const row = {
        kind: input.kind, slug: input.slug, name_hi: input.nameHi, name_en: input.nameEn, description_hi: input.descriptionHi ?? null,
        description_en: input.descriptionEn ?? null, capacity: input.capacity ?? null, units: input.kind === "hall" ? 1 : input.units,
        facilities_hi: input.facilitiesHi, facilities_en: input.facilitiesEn, rules_hi: input.rulesHi ?? null, rules_en: input.rulesEn ?? null,
        is_active: input.isActive, sort_order: input.sortOrder,
      };
      const saved = check(id
        ? await sb.from("resources").update(row).eq("id", id).select("*").single()
        : await sb.from("resources").insert(row).select("*").single());
      // Photos: replace the ordered list.
      check(await sb.from("resource_media").delete().eq("resource_id", saved.id));
      for (const [i, url] of input.photos.entries()) {
        const path = pathOf(url) as string;
        const media = check(await sb.from("media").upsert({ path, tag: input.kind }, { onConflict: "path" }).select("id").single());
        check(await sb.from("resource_media").insert({ resource_id: saved.id, media_id: media.id, sort_order: i }));
      }
      return (await withPhotos([saved]))[0];
    },
    async rates(resourceId) { need("viewer"); return check(await sb.from("rates").select("*").eq("resource_id", resourceId)).map(toRate); },
    async saveRate(id, input) {
      need("super");
      const row = {
        resource_id: input.resourceId, slot: input.slot, amount_paise: input.amountPaise, advance_percent: input.advancePercent,
        deposit_paise: input.depositPaise, valid_from: input.validFrom ?? null, valid_to: input.validTo ?? null,
        label_hi: input.labelHi ?? null, label_en: input.labelEn ?? null,
      };
      return toRate(check(id ? await sb.from("rates").update(row).eq("id", id).select("*").single() : await sb.from("rates").insert(row).select("*").single()));
    },
    async deleteRate(id) { need("super"); check(await sb.from("rates").delete().eq("id", id)); },
  };

  const activeBookings = async (resourceId: string, from: string, to: string): Promise<Booking[]> =>
    check(await sb.from("bookings").select("*").eq("resource_id", resourceId).in("status", ["hold", "tentative", "confirmed"]).lte("date_from", to).gte("date_to", from)).map(toBooking);

  const loadResource = async (id: string): Promise<Resource> => {
    const r = check(await sb.from("resources").select("*").eq("id", id).maybeSingle());
    if (!r) throw new QuoteError("inactive", "Unknown hall or room.");
    return toResource(r);
  };

  const insertBooking = async (input: Parameters<BookingsRepo["request"]>[0], status: Booking["status"], adminNote?: string) => {
    const resource = await loadResource(input.resourceId);
    const rates = check(await sb.from("rates").select("*").eq("resource_id", resource.id)).map(toRate);
    const q = quoteFor({ request: input, resource, rates, existing: await activeBookings(resource.id, input.dateFrom, input.dateTo) });
    // Public requests are enquiries, but we still refuse dates that are already taken.
    if (!q.available) throw new BookingConflictError();
    const row = check(await sb.from("bookings").insert({
      resource_id: resource.id, date_from: input.dateFrom, date_to: input.dateTo, slot: input.slot, units: input.units, status,
      total_paise: q.totalPaise, advance_paise: q.advancePaise, name: input.name, mobile: input.mobile, email: input.email ?? null,
      event_type: input.eventType ?? null, guests: input.guests ?? null, message: input.message ?? null, admin_note: adminNote ?? null,
    }).select("*").single());
    return toBooking(row);
  };

  const bookings: BookingsRepo = {
    async publicCalendar(from, to, resourceId) {
      let q = sb.from("public_availability").select("*").lte("date_from", to).gte("date_to", from);
      if (resourceId) q = q.eq("resource_id", resourceId);
      return check(await q).map((r: Row) => ({
        date: String(r.date_from), dateTo: String(r.date_to), resourceId: String(r.resource_id), units: n(r.units),
        slot: r.slot as Booking["slot"], status: r.status as "confirmed" | "tentative",
      }));
    },
    async createEnquiry(input) {
      // Legacy hall enquiry form: attach to the first active hall.
      const hall = check(await sb.from("resources").select("id").eq("kind", "hall").eq("is_active", true).order("sort_order").limit(1).maybeSingle());
      const row = check(await sb.from("bookings").insert({
        resource_id: hall?.id, date_from: input.date, date_to: input.date, slot: input.slot, status: "enquiry",
        name: input.name, mobile: input.mobile, event_type: input.eventType, guests: input.guests, message: input.message,
      }).select("*").single());
      return toBooking(row);
    },
    async quote(input) {
      const resource = await loadResource(input.resourceId);
      const rates = check(await sb.from("rates").select("*").eq("resource_id", resource.id)).map(toRate);
      return quoteFor({ request: input, resource, rates, existing: await activeBookings(resource.id, input.dateFrom, input.dateTo) });
    },
    async request(input) { return insertBooking(input, "enquiry"); },
    async createAdmin(input) { need("super"); return insertBooking(input, input.status, input.adminNote); },
    async list() { need("viewer"); return check(await sb.from("bookings").select("*").order("date_from").limit(2000)).map(toBooking); },
    async setStatus(id, status) {
      need("super");
      return toBooking(check(await sb.from("bookings").update({ status }).eq("id", id).select("*").single()));
    },
    async setNote(id, note) {
      need("super");
      return toBooking(check(await sb.from("bookings").update({ admin_note: note }).eq("id", id).select("*").single()));
    },
    async newEnquiryCount() {
      need("viewer");
      const { count } = await sb.from("bookings").select("id", { count: "exact", head: true }).in("status", ["enquiry", "tentative"]);
      return count ?? 0;
    },
  };

  // ───────── membership ─────────

  const membership: MembershipRepo = {
    async plansPublic() { return check(await sb.from("membership_plans").select("*").eq("is_active", true).order("sort_order")).map(toPlan); },
    async plans() { need("viewer"); return check(await sb.from("membership_plans").select("*").order("sort_order")).map(toPlan); },
    async savePlan(id, p) {
      need("super");
      const row = { member_type: p.memberType, name_hi: p.nameHi, name_en: p.nameEn, fee_paise: p.feePaise, validity_months: p.validityMonths, is_active: p.isActive, sort_order: p.sortOrder };
      return toPlan(check(id ? await sb.from("membership_plans").update(row).eq("id", id).select("*").single() : await sb.from("membership_plans").insert(row).select("*").single()));
    },
    async apply(a) {
      const plan = check(await sb.from("membership_plans").select("id").eq("id", a.planId).eq("is_active", true).maybeSingle());
      if (!plan) throw new Error("Choose a membership plan.");
      // Only accept photos uploaded through our applicant-upload endpoint.
      const photo = a.photo && /^applications\/[0-9a-f-]{36}\.(jpe?g|png|webp)$/.test(a.photo) ? a.photo : null;
      const row = check(await sb.from("membership_applications").insert({
        plan_id: a.planId, status: "pending_approval", name: a.name, name_hi: a.nameHi ?? null, father_name: a.fatherName,
        gotra: a.gotra ?? null, village: a.village, dob: a.dob || null, address: a.address ?? null, phone: a.phone, email: a.email ?? null,
        photo_path: photo, proposer_name: a.proposerName ?? null, consent_display: a.consentDisplay,
      }).select("id, status").single());
      return { id: String(row.id), status: row.status };
    },
    async applications(status) {
      need("viewer");
      let q = sb.from("membership_applications").select("*").order("created_at", { ascending: false });
      if (status) q = q.eq("status", status);
      const apps: MembershipApplication[] = check(await q).map(toApplication);
      // Private applicant photos: short-lived signed URLs for the admin screen only.
      const paths = apps.flatMap((a) => (a.photo ? [a.photo] : []));
      if (paths.length) {
        const { data } = await sb.storage.from(PRIVATE_BUCKET).createSignedUrls(paths, 3600);
        const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
        for (const a of apps) if (a.photo) a.photo = byPath.get(a.photo) ?? undefined;
      }
      return apps;
    },
    async approve(id) {
      const me = need("approver");
      const m = check(await sb.rpc("approve_application", { p_app: id, p_actor: me.email })) as Row;
      // Applicant photo: private → public, now that the member consented to listing.
      const app = check(await sb.from("membership_applications").select("photo_path").eq("id", id).single());
      if (app.photo_path) {
        const file = await sb.storage.from(PRIVATE_BUCKET).download(String(app.photo_path));
        if (file.data) {
          const dest = `members/${m.id}.${String(app.photo_path).split(".").pop()}`;
          await sb.storage.from(PUBLIC_BUCKET).upload(dest, file.data, { upsert: true, contentType: file.data.type });
          check(await sb.from("members").update({ photo_path: dest }).eq("id", m.id));
        }
      }
      return toMember(check(await sb.from("members").select("*").eq("id", m.id).single()));
    },
    async reject(id, reason) {
      const me = need("approver");
      return toApplication(check(await sb.rpc("reject_application", { p_app: id, p_actor: me.email, p_reason: reason })) as Row);
    },
    async pendingCount() {
      need("viewer");
      const { count } = await sb.from("membership_applications").select("id", { count: "exact", head: true }).eq("status", "pending_approval");
      return count ?? 0;
    },
  };

  // ───────── content, settings, admin ─────────

  const content: ContentRepo = {
    async all() { return check(await sb.from("page_content").select("*")).map((r: Row) => ({ key: String(r.key), bodyHi: String(r.body_hi), bodyEn: String(r.body_en) })); },
    async set(key, bodyHi, bodyEn) {
      need("super");
      const r = check(await sb.from("page_content").upsert({ key, body_hi: bodyHi, body_en: bodyEn }).select("*").single());
      return { key: String(r.key), bodyHi: String(r.body_hi), bodyEn: String(r.body_en) };
    },
    async invitationPublic(slug) {
      const r = check(await sb.from("invitations").select("*").eq("slug", slug).eq("is_published", true).maybeSingle());
      return r ? toInvitation(r) : null;
    },
    async invitations() { need("viewer"); return check(await sb.from("invitations").select("*").order("event_at")).map(toInvitation); },
    async saveInvitation(id, i) {
      need("super");
      const row = { slug: i.slug, title_hi: i.titleHi, title_en: i.titleEn, body_hi: i.bodyHi, body_en: i.bodyEn, event_at: i.eventAt, venue_hi: i.venueHi, venue_en: i.venueEn, map_url: i.mapUrl ?? null, cover_path: pathOf(i.cover), is_published: i.isPublished };
      return toInvitation(check(id ? await sb.from("invitations").update(row).eq("id", id).select("*").single() : await sb.from("invitations").insert(row).select("*").single()));
    },
  };

  const trust = {
    async get() {
      const r = check(await sb.from("trust_settings").select("*").eq("id", 1).single());
      const t = toTrust(r);
      return actor ? t : { ...t, pan: undefined };
    },
    async update(p: Partial<TrustSettings>) {
      need("super");
      const map: Record<string, unknown> = {
        name_hi: p.nameHi, name_en: p.nameEn, reg_no: p.regNo, address_hi: p.addressHi, address_en: p.addressEn, has_80g: p.has80g,
        reg_80g_no: p.reg80gNo, reg_80g_valid_till: p.reg80gValidTill || undefined, receipt_prefix: p.receiptPrefix, phone: p.phone, email: p.email,
        pan: p.pan, upi_id: p.upiId, gateway_mode: p.gatewayMode, booking_hold_minutes: p.bookingHoldMinutes,
      };
      const row = Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined));
      return toTrust(check(await sb.from("trust_settings").update(row).eq("id", 1).select("*").single()));
    },
  };

  const admin: AdminRepo = {
    async me() { return actor; },
    async users() { need("super"); return check(await sb.from("admins").select("*").order("email")).map((r: Row) => ({ userId: String(r.user_id), email: String(r.email), role: r.role as AdminRole })); },
    async setUser(email, role) {
      const me = need("super");
      const clean = email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new Error("Enter a valid email.");
      const existing = check(await sb.from("admins").select("user_id").eq("email", clean).maybeSingle());
      let userId = existing?.user_id as string | undefined;
      if (!userId) {
        const invited = await sb.auth.admin.inviteUserByEmail(clean, { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/admin/login` });
        if (invited.error && !invited.error.message.toLowerCase().includes("already")) throw new Error(invited.error.message);
        userId = invited.data.user?.id;
        if (!userId) {
          const list = await sb.auth.admin.listUsers({ perPage: 1000 });
          userId = list.data.users.find((u) => u.email?.toLowerCase() === clean)?.id;
        }
        if (!userId) throw new Error("Could not create the login for that email.");
      }
      if (userId === me.userId && role !== "super") throw new Error("You can't lower your own role.");
      check(await sb.from("admins").upsert({ user_id: userId, email: clean, role }));
      return { userId, email: clean, role };
    },
    async removeUser(userId) {
      const me = need("super");
      if (userId === me.userId) throw new Error("You can't remove yourself.");
      check(await sb.from("admins").delete().eq("user_id", userId));
    },
    async audit(limit = 200) {
      need("super");
      return check(await sb.from("audit_log").select("*").order("at", { ascending: false }).limit(Math.min(limit, 1000)))
        .map((r: Row) => ({ id: n(r.id), actor: String(r.actor ?? ""), tableName: String(r.table_name), rowId: String(r.row_id), action: String(r.action), at: String(r.at), before: r.before, after: r.after }));
    },
    async saveFund(id, f) {
      need("super");
      const row = { slug: f.slug, name_hi: f.nameHi, name_en: f.nameEn, sort_order: f.sortOrder };
      return toFund(check(id ? await sb.from("funds").update(row).eq("id", id).select("*").single() : await sb.from("funds").insert(row).select("*").single()));
    },
    async saveTier(id, t) {
      need("super");
      const row = { name_hi: t.nameHi, name_en: t.nameEn, min_amount_paise: t.minAmountPaise, sort_order: t.sortOrder };
      tierCache = null;
      return toTier(check(id ? await sb.from("tiers").update(row).eq("id", id).select("*").single() : await sb.from("tiers").insert(row).select("*").single()));
    },
  };

  return {
    donations,
    funds: { async list() { return check(await sb.from("funds").select("*").eq("is_active", true).order("sort_order")).map(toFund); } },
    tiers: { list: loadTiers },
    members,
    committee,
    bookings,
    trust,
    demo: { async get() { return { upiManual: (await trust.get()).gatewayMode !== "razorpay" }; }, async set() { throw new Error("Use Settings → Payments."); } },
    resources,
    membership,
    content,
    admin,
    verify: {
      async lookup(code) {
        if (!/^[0-9a-f]{12}$/.test(code)) return null;
        const r = check(await sb.from("public_verifications").select("*").eq("code", code).maybeSingle());
        return r ? { kind: r.kind, code: r.code, ref: r.ref, name: or(r.name) ?? null, at: r.at } : null;
      },
    },
    subscribe: () => () => {},
  };
}
