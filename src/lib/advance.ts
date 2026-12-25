import type { Booking, BookingRates } from "./data/types";
import { ROOMS_EVENT } from "./events";

/** Office-side sums for a booking's rent and advance. Money is integer paise. */

type Priced = Pick<Booking, "eventType" | "slot" | "rooms" | "nights">;

/** The usual rent from Admin → Settings, or null while that rate is not set (the office then types it). */
export function usualRent(b: Priced, r: BookingRates): number | null {
  if (b.eventType === ROOMS_EVENT) return r.roomNightPaise && b.rooms && b.nights ? r.roomNightPaise * b.rooms * b.nights : null;
  return (b.slot === "full" ? r.hallFullPaise : r.hallHalfPaise) ?? null;
}

/** The usual advance on a rent, rounded up to a whole rupee; null while no percentage is set. */
export function usualAdvance(rentPaise: number | null, r: BookingRates): number | null {
  if (!rentPaise || !r.advancePercent) return null;
  return Math.min(rentPaise, Math.ceil((rentPaise * r.advancePercent) / 100 / 100) * 100);
}

/** What is left of the advance asked for. */
export const advanceLeft = (b: Pick<Booking, "advanceDuePaise" | "advancePaise">): number =>
  Math.max(0, (b.advanceDuePaise ?? 0) - (b.advancePaise ?? 0));
