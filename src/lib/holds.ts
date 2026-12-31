import type { Booking } from "./data/types";

/** Slot holds (migration 0022). The database decides; this is the same rule for showing it. */

type Holdable = Pick<Booking, "status" | "holdExpiresAt" | "advancePaise" | "payments">;

const moneyIn = (b: Holdable) => (b.advancePaise ?? 0) > 0 || !!b.payments?.some((p) => p.status === "pending");

/** As booking_is_held(): the deadline has not passed, a payment is being checked, or an advance was received. */
export function isHeld(b: Holdable, now: number = Date.now()): boolean {
  return b.status === "tentative" && (moneyIn(b) || (!!b.holdExpiresAt && Date.parse(b.holdExpiresAt) > now));
}

/** The deadline that applies, or null when none does (not on hold, or money is already in). */
export const holdDeadline = (b: Holdable): string | null => (b.status === "tentative" && !moneyIn(b) ? (b.holdExpiresAt ?? null) : null);

/** "23h 05m", "12m 09s": what is left of a hold; null once it has run out. */
export function timeLeft(until: string, now: number): { h: number; m: number; s: number } | null {
  const left = Math.floor((Date.parse(until) - now) / 1000);
  return left > 0 ? { h: Math.floor(left / 3600), m: Math.floor((left % 3600) / 60), s: left % 60 } : null;
}
