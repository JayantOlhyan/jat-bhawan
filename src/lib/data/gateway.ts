"use server";

import { revalidatePath, updateTag } from "next/cache";
import { isLive } from "../supabase/env";
import { adminSession, serviceClient } from "../supabase/server";
import { BookingConflictError } from "./repos";
import { QuoteError } from "./pricing";
import { createSupabaseRepos, ForbiddenError } from "./supabase/repos";
import { notifyBookingConfirmed, notifyDonationVerified, notifyMemberApproved } from "../notify";

/**
 * The only door from the browser to the live database.
 *
 * Every call names a repo method from the allow-list below. The caller is
 * resolved from the Supabase session on the server (2-factor required for
 * admins); each admin method also checks the role itself inside the repo.
 * Public methods are the ones an anonymous visitor may call.
 */

const PUBLIC = new Set([
  "donations.latestPublic", "donations.listPublic", "donations.publicTierCounts", "donations.publicTopByTier", "donations.publicFinancialYears",
  "donations.get", "donations.create",
  "funds.list", "tiers.list", "trust.get", "demo.get",
  "members.listPublic", "committee.listPublic",
  "bookings.publicCalendar", "bookings.createEnquiry", "bookings.quote", "bookings.request",
  "resources.listPublic", "resources.getPublic", "resources.ratesPublic",
  "membership.plansPublic", "membership.apply",
  "content.all", "content.invitationPublic",
  "verify.lookup", "admin.me",
]);

const ADMIN = new Set([
  "donations.list", "donations.verify", "donations.markFailed", "donations.void", "donations.totalsByFund", "donations.pendingCount",
  "members.list", "members.get", "members.create", "members.update",
  "committee.list", "committee.create", "committee.update",
  "bookings.list", "bookings.setStatus", "bookings.setNote", "bookings.createAdmin", "bookings.newEnquiryCount",
  "resources.list", "resources.save", "resources.rates", "resources.saveRate", "resources.deleteRate",
  "membership.plans", "membership.savePlan", "membership.applications", "membership.approve", "membership.reject", "membership.pendingCount",
  "content.set", "content.invitations", "content.saveInvitation",
  "trust.update",
  "admin.users", "admin.setUser", "admin.removeUser", "admin.audit", "admin.saveFund", "admin.saveTier",
]);

const WRITES = /\.(create|verify|markFailed|void|update|setStatus|setNote|createAdmin|save|saveRate|deleteRate|savePlan|approve|reject|set|saveInvitation|setUser|removeUser|saveFund|saveTier|request|createEnquiry|apply)$/;

/** Public pages that show data an admin write can change. */
const AFFECTS: Record<string, string[]> = {
  donations: ["/[locale]", "/[locale]/donors"],
  members: ["/[locale]/members"],
  committee: ["/[locale]", "/[locale]/committee"],
  resources: ["/[locale]/hall", "/[locale]/rooms"],
  membership: ["/[locale]/members", "/[locale]/membership"],
  content: ["/[locale]", "/[locale]/about"],
  trust: ["/[locale]", "/[locale]/contact", "/[locale]/donate"],
  admin: ["/[locale]/donors", "/[locale]/donate"],
};

export type GatewayResult = { ok: true; value: unknown } | { ok: false; error: string; code?: "forbidden" | "conflict" | "quote" | "auth" };

/**
 * Server-side public reads (Server Components). No cookies are read, so
 * public pages stay static/ISR. Only read-only public methods are allowed.
 */
export async function publicRead(path: string, args: unknown[]): Promise<GatewayResult> {
  if (!isLive || !PUBLIC.has(path) || WRITES.test(path)) return { ok: false, error: "Unknown operation.", code: "forbidden" };
  return dispatch(path, args, null);
}

export async function repoCall(path: string, args: unknown[]): Promise<GatewayResult> {
  if (!isLive) return { ok: false, error: "The live database is not configured." };
  if (!PUBLIC.has(path) && !ADMIN.has(path)) return { ok: false, error: "Unknown operation.", code: "forbidden" };
  if (!Array.isArray(args) || args.length > 4) return { ok: false, error: "Bad request." };

  const session = await adminSession();
  const actor = session.state === "ok" ? session.admin : null;
  if (ADMIN.has(path) && !actor) {
    return { ok: false, error: session.state === "needs_mfa" ? "Finish 2-step sign-in first." : "Please sign in again.", code: "auth" };
  }

  return dispatch(path, args, actor);
}

async function dispatch(path: string, args: unknown[], actor: import("./types").AdminUser | null): Promise<GatewayResult> {
  const sb = serviceClient();
  const repos = createSupabaseRepos(sb, actor) as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<unknown>>>;
  const [repo, method] = path.split(".");
  const fn = repos[repo]?.[method];
  if (typeof fn !== "function") return { ok: false, error: "Unknown operation.", code: "forbidden" };

  try {
    const value = await fn(...args);
    if (WRITES.test(path)) {
      if (actor) {
        await sb.from("audit_log").insert({ actor: actor.email, table_name: "action", row_id: path, action: path.split(".")[1], after: { args: redact(args) } });
      }
      for (const p of AFFECTS[repo] ?? []) revalidatePath(p, "page");
      if (path === "content.set") {
        updateTag("content");
        revalidatePath("/[locale]", "layout");
      }
    }
    // Best-effort emails; never fail the action.
    const first = args[0];
    const rec = value as { id?: string; status?: string } | null;
    const jobs: Promise<unknown>[] = [];
    if (path === "donations.verify" && typeof first === "string") jobs.push(notifyDonationVerified(sb, first));
    if (path === "donations.create" && rec?.id && rec.status === "verified") jobs.push(notifyDonationVerified(sb, rec.id));
    if (path === "membership.approve" && typeof first === "string") jobs.push(notifyMemberApproved(sb, first));
    if (path === "bookings.setStatus" && typeof first === "string" && args[1] === "confirmed") jobs.push(notifyBookingConfirmed(sb, first));
    if (jobs.length) await Promise.allSettled(jobs);

    // Plain JSON across the wire.
    return { ok: true, value: value === undefined ? null : JSON.parse(JSON.stringify(value)) };
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: e.message, code: "forbidden" };
    if (e instanceof BookingConflictError) return { ok: false, error: e.message, code: "conflict" };
    if (e instanceof QuoteError) return { ok: false, error: e.message, code: "quote" };
    console.error(`[gateway] ${path}`, e);
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

function redact(args: unknown[]): unknown {
  return JSON.parse(JSON.stringify(args, (k, v) => (/pan|password|secret/i.test(k) ? "[redacted]" : v)));
}
