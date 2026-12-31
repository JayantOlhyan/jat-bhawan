import type { DayStatus } from "./calendar";
import { addDays } from "./calendar";

/**
 * The 24 guest rooms, counted per night. A stay from the 10th for 2 nights uses
 * its rooms on the 10th and 11th; the check-out day is free again. Confirmed
 * bookings and live holds both take rooms, as for the halls. The database
 * applies the same rule (booking_problem(), migration 0022).
 */
export const MAX_NIGHTS = 30;

export interface RoomStay {
  date: string;
  rooms: number;
  nights: number;
  /** "tentative": on hold, so it may still come free. */
  status?: "confirmed" | "tentative";
}

/** Rooms booked on a night, for nights with any. No names: safe for the public page. */
export interface RoomNight {
  date: string;
  /** Confirmed and held together. */
  booked: number;
  /** How many of them are only on hold. */
  held?: number;
}

export interface RoomAvailability {
  total: number;
  /** How long an online request holds its rooms (0: it holds nothing). */
  holdHours?: number;
  nights: RoomNight[];
}

/** Adds up stays per night, for the nights from `from` to `to` (inclusive). */
export function bookedByNight(stays: RoomStay[], from: string, to: string): RoomNight[] {
  const byNight = new Map<string, { booked: number; held: number }>();
  for (const s of stays) {
    for (let n = 0; n < s.nights; n++) {
      const night = addDays(s.date, n);
      if (night >= from && night <= to) {
        const was = byNight.get(night) ?? { booked: 0, held: 0 };
        byNight.set(night, { booked: was.booked + s.rooms, held: was.held + (s.status === "tentative" ? s.rooms : 0) });
      }
    }
  }
  return [...byNight].sort(([a], [b]) => a.localeCompare(b)).map(([date, n]) => ({ date, booked: n.booked, ...(n.held ? { held: n.held } : {}) }));
}

const bookedOn = (a: RoomAvailability, night: string) => a.nights.find((n) => n.date === night)?.booked ?? 0;

export const freeOn = (a: RoomAvailability, night: string): number => Math.max(0, a.total - bookedOn(a, night));

/** The fewest rooms free on any night of a stay: how many can be booked for all of it. */
export function freeForStay(a: RoomAvailability, date: string, nights: number): number {
  let free = a.total;
  for (let n = 0; n < Math.min(nights, MAX_NIGHTS); n++) free = Math.min(free, freeOn(a, addDays(date, n)));
  return free;
}

/** As freeForStay, if every hold were to run out: more than are free now means it is worth waiting. */
export const freeIfHoldsEnd = (a: RoomAvailability, date: string, nights: number): number =>
  freeForStay({ total: a.total, nights: a.nights.map((n) => ({ date: n.date, booked: n.booked - (n.held ?? 0) })) }, date, nights);

export function roomDayStatus(a: RoomAvailability, night: string): DayStatus {
  const free = freeOn(a, night);
  if (free === 0 && a.nights.find((n) => n.date === night)?.held) return "tentative";
  return free === 0 ? "booked" : free < a.total ? "partial" : "available";
}
