import { rupeesToPaise } from "../../money";
import {
  BookingConflictError,
  type AdminRepo,
  type ContentRepo,
  type MembershipRepo,
  type ResourcesRepo,
  type VerifyRepo,
} from "../repos";
import type {
  Booking,
  BookingQuote,
  Invitation,
  Member,
  MembershipApplication,
  MembershipPlan,
  PageContent,
  Rate,
  Resource,
} from "../types";
import { quoteFor } from "../pricing";

/**
 * In-memory demo versions of the modules that only exist fully with Supabase.
 * Not persisted. Enough for the demo pages and admin screens to render and click through.
 */

const id = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}`;
const clone = <T,>(v: T): T => structuredClone(v);

export const DEMO_RESOURCES: Resource[] = [
  {
    id: "res-main-hall", kind: "hall", slug: "main-hall", nameHi: "मुख्य सभागार", nameEn: "Main Hall",
    descriptionHi: "विवाह, सभा और सामाजिक कार्यक्रमों के लिए।", descriptionEn: "For weddings, meetings and community functions.",
    capacity: 500, units: 1, facilitiesHi: ["मंच", "साउंड सिस्टम", "जनरेटर"], facilitiesEn: ["Stage", "Sound system", "Generator"],
    isActive: true, sortOrder: 1, photos: [],
  },
  {
    id: "res-ac-room", kind: "room", slug: "ac-room", nameHi: "एसी कमरा", nameEn: "AC Room",
    capacity: 3, units: 6, facilitiesHi: ["एसी", "संलग्न स्नानघर"], facilitiesEn: ["AC", "Attached bathroom"],
    isActive: true, sortOrder: 2, photos: [],
  },
  {
    id: "res-non-ac-room", kind: "room", slug: "non-ac-room", nameHi: "साधारण कमरा", nameEn: "Non-AC Room",
    capacity: 3, units: 8, facilitiesHi: ["पंखा", "संलग्न स्नानघर"], facilitiesEn: ["Fan", "Attached bathroom"],
    isActive: true, sortOrder: 3, photos: [],
  },
];

export const DEMO_RATES: Rate[] = [
  { id: "rate-1", resourceId: "res-main-hall", slot: "full", amountPaise: rupeesToPaise(51000), advancePercent: 50, depositPaise: rupeesToPaise(10000) },
  { id: "rate-2", resourceId: "res-main-hall", slot: "morning", amountPaise: rupeesToPaise(31000), advancePercent: 50, depositPaise: rupeesToPaise(5000) },
  { id: "rate-3", resourceId: "res-main-hall", slot: "evening", amountPaise: rupeesToPaise(31000), advancePercent: 50, depositPaise: rupeesToPaise(5000) },
  { id: "rate-4", resourceId: "res-ac-room", slot: "night", amountPaise: rupeesToPaise(1500), advancePercent: 100, depositPaise: 0 },
  { id: "rate-5", resourceId: "res-non-ac-room", slot: "night", amountPaise: rupeesToPaise(900), advancePercent: 100, depositPaise: 0 },
];

export const DEMO_PLANS: MembershipPlan[] = [
  { id: "plan-life", memberType: "life", nameHi: "आजीवन सदस्यता", nameEn: "Life membership", feePaise: rupeesToPaise(11000), validityMonths: null, isActive: true, sortOrder: 1 },
  { id: "plan-general", memberType: "general", nameHi: "साधारण सदस्यता (वार्षिक)", nameEn: "General membership (yearly)", feePaise: rupeesToPaise(1100), validityMonths: 12, isActive: true, sortOrder: 2 },
];

export function createMockExtras(deps: {
  bookings: () => Booking[];
  addBooking: (b: Booking) => Booking;
  addMember: (m: Omit<Member, "id">) => Promise<Member>;
}) {
  const resourcesData = clone(DEMO_RESOURCES);
  const ratesData = clone(DEMO_RATES);
  const plansData = clone(DEMO_PLANS);
  const applicationsData: MembershipApplication[] = [];
  const contentData: PageContent[] = [];
  const invitationsData: Invitation[] = [];

  const resources: ResourcesRepo = {
    async listPublic(kind) { return clone(resourcesData.filter((r) => r.isActive && (!kind || r.kind === kind)).sort((a, b) => a.sortOrder - b.sortOrder)); },
    async getPublic(slug) { return clone(resourcesData.find((r) => r.slug === slug && r.isActive) ?? null); },
    async ratesPublic(resourceId) { return clone(ratesData.filter((r) => !resourceId || r.resourceId === resourceId)); },
    async list() { return clone(resourcesData); },
    async save(rid, input) {
      if (rid) {
        const i = resourcesData.findIndex((r) => r.id === rid);
        if (i < 0) throw new Error("Not found");
        resourcesData[i] = { ...input, id: rid };
        return clone(resourcesData[i]);
      }
      const r = { ...input, id: id("res") };
      resourcesData.push(r);
      return clone(r);
    },
    async rates(resourceId) { return clone(ratesData.filter((r) => r.resourceId === resourceId)); },
    async saveRate(rid, input) {
      if (rid) {
        const i = ratesData.findIndex((r) => r.id === rid);
        ratesData[i] = { ...input, id: rid };
        return clone(ratesData[i]);
      }
      const r = { ...input, id: id("rate") };
      ratesData.push(r);
      return clone(r);
    },
    async deleteRate(rid) {
      const i = ratesData.findIndex((r) => r.id === rid);
      if (i >= 0) ratesData.splice(i, 1);
    },
  };

  const quote = (input: Parameters<typeof quoteFor>[0]["request"]): BookingQuote => {
    const resource = resourcesData.find((r) => r.id === input.resourceId);
    if (!resource) throw new Error("Unknown hall or room");
    return quoteFor({ request: input, resource, rates: ratesData, existing: deps.bookings() });
  };

  const membership: MembershipRepo = {
    async plansPublic() { return clone(plansData.filter((p) => p.isActive)); },
    async plans() { return clone(plansData); },
    async savePlan(pid, input) {
      if (pid) {
        const i = plansData.findIndex((p) => p.id === pid);
        plansData[i] = { ...input, id: pid };
        return clone(plansData[i]);
      }
      const p = { ...input, id: id("plan") };
      plansData.push(p);
      return clone(p);
    },
    async apply(input) {
      const a: MembershipApplication = { ...input, id: id("app"), status: "pending_approval", createdAt: new Date().toISOString() };
      applicationsData.push(a);
      return { id: a.id, status: a.status };
    },
    async applications(status) { return clone(applicationsData.filter((a) => !status || a.status === status)); },
    async approve(aid) {
      const a = applicationsData.find((x) => x.id === aid);
      if (!a) throw new Error("Not found");
      if (a.status !== "pending_approval") throw new Error(`Application is ${a.status}`);
      const plan = plansData.find((p) => p.id === a.planId);
      const m = await deps.addMember({
        name: a.name, nameHi: a.nameHi, fatherName: a.fatherName, gotra: a.gotra ?? "", village: a.village,
        memberType: plan?.memberType ?? "general", phone: a.phone, phonePublic: false, consentDisplay: a.consentDisplay,
      });
      a.status = "approved";
      a.memberId = m.id;
      a.decidedAt = new Date().toISOString();
      return m;
    },
    async reject(aid, reason) {
      const a = applicationsData.find((x) => x.id === aid);
      if (!a) throw new Error("Not found");
      if (!reason.trim()) throw new Error("A reason is required");
      a.status = "rejected";
      a.rejectReason = reason.trim();
      return clone(a);
    },
    async pendingCount() { return applicationsData.filter((a) => a.status === "pending_approval").length; },
  };

  const content: ContentRepo = {
    async all() { return clone(contentData); },
    async set(key, bodyHi, bodyEn) {
      const i = contentData.findIndex((c) => c.key === key);
      const c = { key, bodyHi, bodyEn };
      if (i >= 0) contentData[i] = c; else contentData.push(c);
      return clone(c);
    },
    async invitationPublic(slug) { return clone(invitationsData.find((x) => x.slug === slug && x.isPublished) ?? null); },
    async invitations() { return clone(invitationsData); },
    async saveInvitation(iid, input) {
      if (iid) {
        const i = invitationsData.findIndex((x) => x.id === iid);
        invitationsData[i] = { ...input, id: iid };
        return clone(invitationsData[i]);
      }
      const x = { ...input, id: id("inv") };
      invitationsData.push(x);
      return clone(x);
    },
  };

  const demoOnly = () => { throw new Error("Available once the live database is connected."); };
  const admin: AdminRepo = {
    async me() { return null; },
    async users() { return []; },
    async setUser() { return demoOnly(); },
    async removeUser() { return demoOnly(); },
    async audit() { return []; },
    async saveFund() { return demoOnly(); },
    async saveTier() { return demoOnly(); },
  };

  const verify: VerifyRepo = { async lookup() { return null; } };

  const requestBooking = (input: Parameters<typeof quoteFor>[0]["request"] & Omit<Booking, "id" | "date" | "status" | "createdAt" | "slot" | "units" | "guests" | "eventType" | "message"> & { eventType?: string; guests?: number; message?: string }, status: Booking["status"]) => {
    const q = quote(input);
    if (!q.available) throw new BookingConflictError();
    return deps.addBooking({
      id: id("bk"), resourceId: input.resourceId, date: input.dateFrom, dateTo: input.dateTo, slot: input.slot, units: input.units,
      status, name: input.name, mobile: input.mobile, email: input.email, eventType: input.eventType ?? "", guests: input.guests ?? 0,
      message: input.message ?? "", totalPaise: q.totalPaise, advancePaise: q.advancePaise, createdAt: new Date().toISOString(),
    });
  };

  const unitsOf = (resourceId: string) => resourcesData.find((r) => r.id === resourceId)?.units ?? 1;

  return { resources, membership, content, admin, verify, quote, requestBooking, unitsOf };
}
