import type { Booking, BookingQuote, BookingSlot, Rate, Resource } from "./types";

/**
 * Price + availability for a hall/room request. Pure; the database trigger
 * `check_booking_capacity` is still the final guard against double booking.
 */

export interface QuoteRequest {
  resourceId: string;
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // inclusive; halls: same as dateFrom
  slot: BookingSlot;
  units: number;
}

const DAY = 86_400_000;
export const toDay = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const fromDay = (t: number) => new Date(t).toISOString().slice(0, 10);

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = toDay(from); t <= toDay(to); t += DAY) out.push(fromDay(t));
  return out;
}

export const slotsClash = (a: BookingSlot, b: BookingSlot) => a === b || a === "full" || b === "full";

export function blocks(b: Pick<Booking, "status" | "holdExpiresAt">, now = Date.now()): boolean {
  if (b.status === "hold") return !!b.holdExpiresAt && Date.parse(b.holdExpiresAt) > now;
  return b.status === "tentative" || b.status === "confirmed";
}

/** The rate for a slot on a date: a dated (seasonal) rate beats an undated one. */
export function rateFor(rates: readonly Rate[], resourceId: string, slot: BookingSlot, day: string): Rate | null {
  const matching = rates.filter(
    (r) => r.resourceId === resourceId && r.slot === slot && (!r.validFrom || r.validFrom <= day) && (!r.validTo || r.validTo >= day),
  );
  return matching.find((r) => r.validFrom || r.validTo) ?? matching[0] ?? null;
}

/** Units still free on each day for this slot. */
export function freeUnits(resource: Resource, slot: BookingSlot, days: string[], existing: readonly Booking[], now = Date.now()): number {
  let min = resource.units;
  for (const day of days) {
    let used = 0;
    for (const b of existing) {
      if (b.resourceId !== resource.id || !blocks(b, now) || !slotsClash(b.slot, slot)) continue;
      const end = b.dateTo ?? b.date;
      if (day >= b.date && day <= end) used += b.units ?? 1;
    }
    min = Math.min(min, resource.units - used);
  }
  return Math.max(0, min);
}

export class QuoteError extends Error {
  constructor(public code: "dates" | "slot" | "units" | "norate" | "inactive", message: string) {
    super(message);
    this.name = "QuoteError";
  }
}

export function quoteFor(args: {
  request: QuoteRequest;
  resource: Resource;
  rates: readonly Rate[];
  existing: readonly Booking[];
  now?: number;
}): BookingQuote {
  const { request: q, resource, rates, existing } = args;
  if (!resource.isActive) throw new QuoteError("inactive", "This hall or room is not open for booking.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(q.dateTo) || q.dateTo < q.dateFrom) {
    throw new QuoteError("dates", "Choose valid dates.");
  }
  if (!Number.isInteger(q.units) || q.units < 1 || q.units > resource.units) throw new QuoteError("units", "Choose a valid number of rooms.");

  let days: string[];
  if (resource.kind === "hall") {
    if (q.slot === "night") throw new QuoteError("slot", "Choose a slot.");
    if (q.dateTo !== q.dateFrom) throw new QuoteError("dates", "A hall is booked for one day at a time.");
    days = [q.dateFrom];
  } else {
    if (q.slot !== "night") throw new QuoteError("slot", "Rooms are booked per night.");
    // dateTo is the last night stayed (checkout the morning after).
    days = eachDay(q.dateFrom, q.dateTo);
    if (days.length > 30) throw new QuoteError("dates", "Rooms can be booked for up to 30 nights.");
  }

  let total = 0;
  let advance = 0;
  let deposit = 0;
  for (const day of days) {
    const rate = rateFor(rates, resource.id, q.slot, day);
    if (!rate) throw new QuoteError("norate", "No rate is set for this slot yet. Please contact the office.");
    const amount = rate.amountPaise * q.units;
    total += amount;
    advance += Math.round((amount * rate.advancePercent) / 100);
    deposit = Math.max(deposit, rate.depositPaise);
  }

  return {
    resourceId: resource.id,
    slot: q.slot,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
    units: q.units,
    periods: days.length,
    totalPaise: total,
    advancePaise: advance,
    depositPaise: deposit,
    available: freeUnits(resource, q.slot, days, existing, args.now) >= q.units,
  };
}
