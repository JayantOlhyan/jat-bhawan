import { describe, expect, it } from "vitest";
import { advanceLeft, usualAdvance, usualRent } from "./advance";
import type { BookingRates } from "./data/types";
import { bookedByNight, freeForStay, freeIfHoldsEnd, freeOn, roomDayStatus } from "./rooms";

describe("guest rooms per night", () => {
  const stays = [
    { date: "2027-01-10", rooms: 20, nights: 3 }, // 10, 11, 12
    { date: "2027-01-12", rooms: 4, nights: 2 }, // 12, 13
  ];
  const a = { total: 24, nights: bookedByNight(stays, "2027-01-11", "2027-01-31") };

  it("adds up overlapping stays, frees the check-out day and keeps to the range asked for", () => {
    expect(a.nights).toEqual([{ date: "2027-01-11", booked: 20 }, { date: "2027-01-12", booked: 24 }, { date: "2027-01-13", booked: 4 }]);
    expect(freeOn(a, "2027-01-14")).toBe(24);
  });
  it("a stay can have only as many rooms as its fullest night leaves", () => {
    expect(freeForStay(a, "2027-01-11", 1)).toBe(4);
    expect(freeForStay(a, "2027-01-11", 2)).toBe(0);
    expect(freeForStay(a, "2027-01-13", 5)).toBe(20);
  });
  it("shows a night as booked only when every room is taken", () => {
    expect(["2027-01-11", "2027-01-12", "2027-01-14"].map((d) => roomDayStatus(a, d))).toEqual(["partial", "booked", "available"]);
  });
  it("rooms on hold are not free, but are worth waiting for", () => {
    const h = { total: 24, nights: bookedByNight([{ date: "2027-01-10", rooms: 10, nights: 1, status: "confirmed" }, { date: "2027-01-10", rooms: 14, nights: 1, status: "tentative" }], "2027-01-10", "2027-01-10") };
    expect(h.nights).toEqual([{ date: "2027-01-10", booked: 24, held: 14 }]);
    expect(freeForStay(h, "2027-01-10", 1)).toBe(0);
    expect(freeIfHoldsEnd(h, "2027-01-10", 1)).toBe(14);
    expect(roomDayStatus(h, "2027-01-10")).toBe("tentative");
  });
  it("never shows fewer than none (the number of rooms was lowered later)", () => {
    expect(freeOn({ total: 10, nights: [{ date: "2027-01-11", booked: 20 }] }, "2027-01-11")).toBe(0);
  });
});

describe("rent and advance", () => {
  // Test numbers, not the trust's rates.
  const rates: BookingRates = { roomsTotal: 24, hallFullPaise: 1000_00, hallHalfPaise: 600_00, roomNightPaise: 100_00, advancePercent: 33, requestHoldHours: 24, payHoldHours: 48 };
  const none: BookingRates = { roomsTotal: 24, hallFullPaise: null, hallHalfPaise: null, roomNightPaise: null, advancePercent: null, requestHoldHours: 24, payHoldHours: 48 };

  it("works out the usual rent, and gives none while a rate is not set", () => {
    expect(usualRent({ eventType: "wedding", slot: "full" }, rates)).toBe(1000_00);
    expect(usualRent({ eventType: "wedding", slot: "evening" }, rates)).toBe(600_00);
    expect(usualRent({ eventType: "rooms", slot: "full", rooms: 3, nights: 2 }, rates)).toBe(600_00);
    expect(usualRent({ eventType: "rooms", slot: "full", rooms: null, nights: null }, rates)).toBeNull();
    expect(usualRent({ eventType: "wedding", slot: "full" }, none)).toBeNull();
  });
  it("rounds the advance up to a whole rupee, never above the rent", () => {
    expect(usualAdvance(1001_00, rates)).toBe(331_00);
    expect(usualAdvance(1_00, { ...rates, advancePercent: 99 })).toBe(1_00);
    expect(usualAdvance(1000_00, none)).toBeNull();
    expect(usualAdvance(null, rates)).toBeNull();
  });
  it("asks only for what has not been received", () => {
    expect(advanceLeft({ advanceDuePaise: 500_00, advancePaise: 200_00 })).toBe(300_00);
    expect(advanceLeft({ advanceDuePaise: 500_00, advancePaise: 700_00 })).toBe(0);
    expect(advanceLeft({ advanceDuePaise: null, advancePaise: null })).toBe(0);
  });
});
