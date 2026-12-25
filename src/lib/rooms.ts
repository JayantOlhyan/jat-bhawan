import type { DayStatus } from "./calendar";
import { addDays } from "./calendar";

/**
 * The 24 guest rooms, counted per night. A stay from the 10th for 2 nights uses
 * its rooms on the 10th and 11th; the check-out day is free again. Only
 * confirmed bookings hold rooms, as for the halls. The database applies the
 * same rule when a booking is confirmed (booking_problem(), migration 0021).
 */
export const MAX_NIGHTS = 30;

export interface RoomStay {
  date: string;
  rooms: number;
  nights: number;
}

/** Rooms booked on a night, for nights with any. No names: safe for the public page. */
export interface RoomNight {
  date: string;
  booked: number;
}

export interface RoomAvailability {
  total: number;
  nights: RoomNight[];
}

/** Adds up confirmed stays per night, for the nights from `from` to `to` (inclusive). */
export function bookedByNight(stays: RoomStay[], from: string, to: string): RoomNight[] {
  const byNight = new Map<string, number>();
  for (const s of stays) {
    for (let n = 0; n < s.nights; n++) {
      const night = addDays(s.date, n);
      if (night >= from && night <= to) byNight.set(night, (byNight.get(night) ?? 0) + s.rooms);
    }
  }
  return [...byNight].sort(([a], [b]) => a.localeCompare(b)).map(([date, booked]) => ({ date, booked }));
}

const bookedOn = (a: RoomAvailability, night: string) => a.nights.find((n) => n.date === night)?.booked ?? 0;

export const freeOn = (a: RoomAvailability, night: string): number => Math.max(0, a.total - bookedOn(a, night));

/** The fewest rooms free on any night of a stay: how many can be booked for all of it. */
export function freeForStay(a: RoomAvailability, date: string, nights: number): number {
  let free = a.total;
  for (let n = 0; n < Math.min(nights, MAX_NIGHTS); n++) free = Math.min(free, freeOn(a, addDays(date, n)));
  return free;
}

export function roomDayStatus(a: RoomAvailability, night: string): DayStatus {
  const free = freeOn(a, night);
  return free === 0 ? "booked" : free < a.total ? "partial" : "available";
}
