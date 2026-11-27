import { describe, expect, it } from "vitest";
import { DEMO_RATES, DEMO_RESOURCES } from "./mock/extra";
import { freeUnits, quoteFor, QuoteError, rateFor } from "./pricing";
import type { Booking } from "./types";

const hall = DEMO_RESOURCES[0];
const room = DEMO_RESOURCES[1]; // 6 units, ₹1,500/night, 100% advance
const bk = (p: Partial<Booking>): Booking => ({
  id: Math.random().toString(), date: "2026-12-20", slot: "full", status: "confirmed", name: "x", mobile: "9", eventType: "", guests: 0, message: "", createdAt: "", ...p,
});

describe("quoteFor", () => {
  it("prices a hall slot with advance and deposit", () => {
    const q = quoteFor({ request: { resourceId: hall.id, dateFrom: "2026-12-20", dateTo: "2026-12-20", slot: "full", units: 1 }, resource: hall, rates: DEMO_RATES, existing: [] });
    expect(q).toMatchObject({ totalPaise: 5_100_000, advancePaise: 2_550_000, depositPaise: 1_000_000, available: true, periods: 1 });
  });

  it("blocks a full day when a morning slot is taken, but not the evening", () => {
    const existing = [bk({ resourceId: hall.id, slot: "morning" })];
    const base = { resourceId: hall.id, dateFrom: "2026-12-20", dateTo: "2026-12-20", units: 1 } as const;
    expect(quoteFor({ request: { ...base, slot: "full" }, resource: hall, rates: DEMO_RATES, existing }).available).toBe(false);
    expect(quoteFor({ request: { ...base, slot: "evening" }, resource: hall, rates: DEMO_RATES, existing }).available).toBe(true);
  });

  it("prices rooms per night × units and checks capacity on every night", () => {
    const existing = [bk({ resourceId: room.id, slot: "night", date: "2026-12-11", dateTo: "2026-12-11", units: 5 })];
    const base = { resourceId: room.id, dateFrom: "2026-12-10", dateTo: "2026-12-12", slot: "night" as const };
    const one = quoteFor({ request: { ...base, units: 1 }, resource: room, rates: DEMO_RATES, existing });
    expect(one).toMatchObject({ periods: 3, totalPaise: 450_000, advancePaise: 450_000, available: true });
    expect(quoteFor({ request: { ...base, units: 2 }, resource: room, rates: DEMO_RATES, existing }).available).toBe(false);
  });

  it("ignores enquiries, cancellations and expired holds", () => {
    const now = Date.parse("2026-12-01T10:00:00Z");
    const existing = [
      bk({ resourceId: hall.id, status: "enquiry" }),
      bk({ resourceId: hall.id, status: "cancelled" }),
      bk({ resourceId: hall.id, status: "hold", holdExpiresAt: "2026-12-01T09:59:00Z" }),
    ];
    expect(freeUnits(hall, "full", ["2026-12-20"], existing, now)).toBe(1);
    expect(freeUnits(hall, "full", ["2026-12-20"], [bk({ resourceId: hall.id, status: "hold", holdExpiresAt: "2026-12-01T10:05:00Z" })], now)).toBe(0);
  });

  it("rejects bad requests", () => {
    const r = (p: object) => () => quoteFor({ request: { resourceId: hall.id, dateFrom: "2026-12-20", dateTo: "2026-12-20", slot: "full", units: 1, ...p }, resource: hall, rates: DEMO_RATES, existing: [] });
    expect(r({ dateTo: "2026-12-21" })).toThrow(QuoteError);
    expect(r({ slot: "night" })).toThrow(QuoteError);
    expect(r({ units: 2 })).toThrow(QuoteError);
    expect(() => quoteFor({ request: { resourceId: room.id, dateFrom: "2026-12-20", dateTo: "2026-12-20", slot: "full", units: 1 }, resource: room, rates: DEMO_RATES, existing: [] })).toThrow(QuoteError);
  });

  it("prefers a seasonal rate inside its window", () => {
    const rates = [...DEMO_RATES, { id: "s", resourceId: hall.id, slot: "full" as const, amountPaise: 7_100_000, advancePercent: 50, depositPaise: 0, validFrom: "2026-11-15", validTo: "2027-02-28" }];
    expect(rateFor(rates, hall.id, "full", "2026-12-20")?.id).toBe("s");
    expect(rateFor(rates, hall.id, "full", "2027-04-01")?.id).toBe("rate-1");
  });
});
