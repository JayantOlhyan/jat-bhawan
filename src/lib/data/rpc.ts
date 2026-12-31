import "server-only";
import { z } from "zod";
import { istDateKey } from "../fy";
import { eventKey, isEventType, ROOMS_EVENT } from "../events";
import { bookingDateSchema, bookingSlotSchema, hallSchema, MOBILE_RE, normaliseMobile } from "../schemas";
import { MAX_NIGHTS } from "../rooms";
import type { Repos } from "./repos";

/**
 * Which repository methods the browser may call through /api/rpc, and who may
 * call them. Anything not listed here is refused. "public" methods return
 * only public projections (or validate their input); "admin" needs a signed-in
 * admin. Online donations do NOT go through here: /api/donate creates them and
 * only a verified gateway payment (/api/donate/verify, the webhook) marks them paid.
 */

export type Access = "public" | "admin";

export const RPC_METHODS = {
  "donations.latestPublic": "public",
  "donations.listPublic": "public",
  "donations.publicTierCounts": "public",
  "donations.publicTopByTier": "public",
  "donations.publicFinancialYears": "public",
  "donations.getReceipt": "public",
  "donations.list": "admin",
  "donations.get": "admin",
  "donations.create": "admin",
  "donations.verify": "admin",
  "donations.markFailed": "admin",
  "donations.void": "admin",
  "donations.setEnglish": "admin",
  "donations.setDisplay": "admin",
  "donations.totalsByFund": "admin",
  "donations.pendingCount": "admin",
  "donations.messages": "admin",

  "funds.list": "public",
  "funds.listAll": "admin",
  "funds.create": "admin",
  "funds.update": "admin",

  "tiers.list": "public",
  "tiers.create": "admin",
  "tiers.update": "admin",
  "tiers.remove": "admin",

  "members.listPublic": "public",
  "members.list": "admin",
  "members.create": "admin",
  "members.update": "admin",
  "members.remove": "admin",

  "committee.listPublic": "public",
  "committee.list": "admin",
  "committee.create": "admin",
  "committee.update": "admin",
  "committee.remove": "admin",

  "bookings.publicCalendar": "public",
  "bookings.publicRooms": "public",
  "bookings.createEnquiry": "public",
  "bookings.hold": "public",
  "bookings.list": "admin",
  "bookings.createAdmin": "admin",
  "bookings.setStatus": "admin",
  "bookings.updateDetails": "admin",
  "bookings.remove": "admin",
  "bookings.newEnquiryCount": "admin",
  "bookings.messages": "admin",
  "bookings.getRates": "admin",
  "bookings.setRates": "admin",
  "bookings.askAdvance": "admin",
  "bookings.extendHold": "admin",
  "bookings.verifyPayment": "admin",
  "bookings.rejectPayment": "admin",
  "bookings.pendingPaymentCount": "admin",

  "trust.get": "public",
  "trust.update": "admin",

  "content.overrides": "public",
  "content.listAll": "admin",
  "content.set": "admin",

  "photos.listPublic": "public",
  "photos.listAll": "admin",
  "photos.create": "admin",
  "photos.update": "admin",
  "photos.remove": "admin",

  "admin.sampleCounts": "admin",
  "admin.removeSampleData": "admin",
  "admin.recentMessages": "admin",

  "membership.plansPublic": "public",
  "membership.plans": "admin",
  "membership.savePlan": "admin",
  "membership.applications": "admin",
  "membership.photoUrl": "admin",
  "membership.approve": "admin",
  "membership.reject": "admin",
  "membership.pendingCount": "admin",
  "membership.messages": "admin",

  // Public pages read invitations and news on the server (getServerRepos), so nothing here is public.
  "invitations.list": "admin",
  "invitations.save": "admin",
  "invitations.remove": "admin",
  "news.list": "admin",
  "news.save": "admin",
  "news.remove": "admin",
} as const satisfies Record<string, Access>;

export type RpcMethod = keyof typeof RPC_METHODS;

export function isRpcMethod(m: string): m is RpcMethod {
  return Object.hasOwn(RPC_METHODS, m);
}

/** Public writes get their input checked on the server, not just in the form. */
const enquiryInput = z.object({
  date: bookingDateSchema.refine((d) => d >= istDateKey(new Date()), "date in the past"),
  slot: bookingSlotSchema,
  // The hall asked for; null or left out (a page opened before halls) is either hall. Dropped for guest rooms.
  hall: hallSchema.nullish().transform((h) => h ?? null),
  name: z.string().trim().min(2).max(80),
  mobile: z.string().transform(normaliseMobile).refine((v) => MOBILE_RE.test(v), "mobile"),
  // Stored as the key; a label in either language (from a page opened before keys) is mapped to it.
  eventType: z.string().transform(eventKey).refine(isEventType, "event type"),
  guests: z.number().int().min(1).max(2000),
  message: z.string().trim().max(500),
  // Guest rooms; null or left out (a page opened before they were recorded) and the office fills them in.
  rooms: z.number().int().min(1).max(24).nullish().transform((n) => n ?? null),
  nights: z.number().int().min(1).max(MAX_NIGHTS).nullish().transform((n) => n ?? null),
}).transform((v) => (v.eventType === ROOMS_EVENT ? { ...v, hall: null } : { ...v, rooms: null, nights: null }));

/** Filters a visitor can put in the donor-wall URL: free text, but bounded. */
const donorFilters = {
  search: z.string().max(100).optional(),
  fundId: z.string().max(60).optional(),
  fy: z.string().max(20).optional(),
  tierId: z.string().max(60).optional(),
};
export const MAX_PUBLIC_PAGE_SIZE = 100;
/** The hall calendar asks for one month grid (at most 6 weeks); a little over three months is the most any view needs. */
export const MAX_CALENDAR_DAYS = 93;
const daysBetween = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;

const calendarRange = z
  .tuple([bookingDateSchema, bookingDateSchema])
  .refine(([from, to]) => daysBetween(from, to) >= 0 && daysBetween(from, to) <= MAX_CALENDAR_DAYS, `from must be on or before to, at most ${MAX_CALENDAR_DAYS} days apart`);

const PUBLIC_ARG_SCHEMAS: Partial<Record<RpcMethod, z.ZodType<unknown[]>>> = {
  "donations.listPublic": z.tuple([
    z.object({
      ...donorFilters,
      page: z.number().int().min(1).max(100_000).optional(),
      pageSize: z.number().int().min(1).max(MAX_PUBLIC_PAGE_SIZE).optional(),
      sort: z.enum(["newest", "tier"]).optional(),
    }),
  ]),
  "donations.publicTierCounts": z.tuple([z.object(donorFilters).optional()]),
  "bookings.publicCalendar": calendarRange,
  "bookings.publicRooms": calendarRange,
  "bookings.createEnquiry": z.tuple([enquiryInput]),
  "bookings.hold": z.tuple([enquiryInput]),
  "donations.getReceipt": z.tuple([z.string().uuid()]),
  "donations.latestPublic": z.tuple([z.number().int().min(1).max(100)]),
  "donations.publicTopByTier": z.tuple([z.number().int().min(1).max(50)]),
  "content.overrides": z.tuple([z.enum(["hi", "en"])]),
};

export function parsePublicArgs(method: RpcMethod, args: unknown[]): unknown[] {
  const schema = PUBLIC_ARG_SCHEMAS[method];
  return schema ? schema.parse(args) : args;
}

/** Calls `repos[group][name](...args)` for a whitelisted method name. */
export async function callRepo(repos: Repos, method: RpcMethod, args: unknown[]): Promise<unknown> {
  const [group, name] = method.split(".") as [keyof Repos, string];
  const target = repos[group] as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  return target[name](...args);
}

/** Admin writes that change what public pages show: those pages are re-rendered. */
export const REVALIDATES_SITE: ReadonlySet<RpcMethod> = new Set<RpcMethod>([
  "donations.create", "donations.verify", "donations.void", "donations.setEnglish", "donations.setDisplay",
  "funds.create", "funds.update", "tiers.create", "tiers.update", "tiers.remove",
  "members.create", "members.update", "members.remove",
  "committee.create", "committee.update", "committee.remove",
  "bookings.setStatus", "bookings.createAdmin", "bookings.updateDetails", "bookings.remove",
  "trust.update", "membership.savePlan", "membership.approve", "content.set", "photos.create", "photos.update", "photos.remove", "admin.removeSampleData",
  "invitations.save", "invitations.remove", "news.save", "news.remove",
]);
