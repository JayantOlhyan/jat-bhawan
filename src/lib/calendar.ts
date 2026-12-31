import type { PublicBookingDay } from "./data/repos";
import type { BookingSlot, Hall } from "./data/types";
import { HALLS } from "./halls";

export type DayStatus = "available" | "booked" | "partial" | "tentative";

export const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Local "today" key in IST. */
export function todayKeyIST(now = new Date()): string {
  const d = new Date(now.getTime() + 330 * 60000);
  return dayKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Weeks (Mon-first) covering the month; null for padding cells. */
export function monthGrid(year: number, month: number): Array<Array<string | null>> {
  const first = new Date(Date.UTC(year, month, 1));
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: Array<string | null> = [...Array(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(dayKey(year, month, d));
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<string | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

type Half = "morning" | "evening";
const HALVES: Record<BookingSlot, readonly Half[]> = { full: ["morning", "evening"], morning: ["morning"], evening: ["evening"] };

/**
 * The halls taken in each half of the day by the bookings given. A confirmed
 * booking without a hall (only possible from before halls were recorded) holds
 * both, as the database's clash rule treats it.
 */
function takenHalls(entries: PublicBookingDay[]): Record<Half, Set<Hall>> {
  const held: Record<Half, Set<Hall>> = { morning: new Set(), evening: new Set() };
  for (const e of entries) {
    for (const half of HALVES[e.slot]) for (const h of e.hall ? [e.hall] : HALLS) held[half].add(h);
  }
  return held;
}

const confirmed = (entries: PublicBookingDay[]) => entries.filter((e) => e.status === "confirmed");
const allTaken = (held: Record<Half, Set<Hall>>) => held.morning.size === HALLS.length && held.evening.size === HALLS.length;

/**
 * Two halls: a day is "booked" only when both halls are confirmed for the whole
 * day. "tentative" (on hold): nothing is free now, or nothing is confirmed yet,
 * because of holds. "partial" when any hall is confirmed for any part of it.
 */
export function dayStatus(entries: PublicBookingDay[]): DayStatus {
  if (!entries.length) return "available";
  if (allTaken(takenHalls(confirmed(entries)))) return "booked";
  if (allTaken(takenHalls(entries)) || !confirmed(entries).length) return "tentative";
  return "partial";
}

/** The halls neither booked nor on hold for a slot on this day (for a full day, free both morning and evening). */
export function freeHalls(entries: PublicBookingDay[], slot: BookingSlot): Hall[] {
  const held = takenHalls(entries);
  return HALLS.filter((h) => HALVES[slot].every((half) => !held[half].has(h)));
}

/** Is the slot taken on this day: in the hall asked for, or, for either hall (null), in both? */
export function slotTaken(entries: PublicBookingDay[], slot: BookingSlot, hall: Hall | null = null): boolean {
  const free = freeHalls(entries, slot);
  return hall ? !free.includes(hall) : free.length === 0;
}

export type SlotState = { state: "free" | "booked" } | { state: "held"; until: string | null };

/** One hall and slot, as a seat on a seat map: free, on hold (and until when), or booked. */
export function slotState(entries: PublicBookingDay[], hall: Hall, slot: BookingSlot): SlotState {
  const inTheWay = entries.filter((e) => (e.hall === null || e.hall === hall) && HALVES[e.slot].some((h) => HALVES[slot].includes(h)));
  if (confirmed(inTheWay).length) return { state: "booked" };
  if (!inTheWay.length) return { state: "free" };
  // Free only once every hold in the way has ended; one without a deadline (payment being checked) has no known end.
  const ends = inTheWay.map((e) => e.holdUntil ?? null);
  return { state: "held", until: ends.includes(null) ? null : (ends as string[]).sort().at(-1)! };
}
