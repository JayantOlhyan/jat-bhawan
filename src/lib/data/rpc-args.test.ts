import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { isRpcMethod, parsePublicArgs, RPC_METHODS } = await import("./rpc");

describe("public rpc arguments are bounded", () => {
  it("donations.listPublic: pageSize 1–100, page a whole number ≥ 1", () => {
    expect(parsePublicArgs("donations.listPublic", [{ page: 2, pageSize: 24, sort: "tier", q: "x" }])).toEqual([{ page: 2, pageSize: 24, sort: "tier" }]);
    for (const bad of [{ pageSize: 0 }, { pageSize: 101 }, { pageSize: 1e9 }, { page: 0 }, { page: 1.5 }, { page: -3 }, { search: "x".repeat(101) }]) {
      expect(() => parsePublicArgs("donations.listPublic", [bad])).toThrow();
    }
  });
  it("donations.publicTierCounts: filters optional, bounded", () => {
    expect(parsePublicArgs("donations.publicTierCounts", [])).toEqual([]);
    expect(parsePublicArgs("donations.publicTierCounts", [{ fy: "2026-27" }])).toEqual([{ fy: "2026-27" }]);
    expect(() => parsePublicArgs("donations.publicTierCounts", [{ tierId: "x".repeat(61) }])).toThrow();
  });
  it("bookings.publicCalendar: real dates, from ≤ to, at most 93 days", () => {
    expect(parsePublicArgs("bookings.publicCalendar", ["2026-12-01", "2027-01-11"])).toEqual(["2026-12-01", "2027-01-11"]);
    expect(parsePublicArgs("bookings.publicCalendar", ["2026-12-01", "2027-03-04"])).toHaveLength(2); // 93 days
    for (const bad of [["2026-12-01", "2027-03-05"], ["2027-01-01", "2026-12-01"], ["2026-13-01", "2026-12-31"], ["2026-12-01"], ["0000-01-01", "9999-12-31"]]) {
      expect(() => parsePublicArgs("bookings.publicCalendar", bad)).toThrow();
    }
  });
  it("bookings.createEnquiry stores the event key, whatever language the label came in", () => {
    const base = { date: "2099-01-01", slot: "full", name: "Ram", mobile: "9876543210", guests: 100, message: "" };
    for (const [given, key] of [["wedding", "wedding"], ["Wedding", "wedding"], ["विवाह", "wedding"], ["Bhaat ceremony", "bhaat"], ["सामाजिक बैठक", "meeting"]]) {
      expect((parsePublicArgs("bookings.createEnquiry", [{ ...base, eventType: given }])[0] as { eventType: string }).eventType).toBe(key);
    }
    expect(() => parsePublicArgs("bookings.createEnquiry", [{ ...base, eventType: "<script>" }])).toThrow();
    expect(() => parsePublicArgs("bookings.createEnquiry", [{ ...base, eventType: "rooms", date: "2099-02-29" }])).toThrow();
  });
  it("bookings.createEnquiry takes a hall or either; guest rooms never keep one", () => {
    const base = { date: "2099-01-01", slot: "full", name: "Ram", mobile: "9876543210", eventType: "wedding", guests: 100, message: "" };
    const hallOf = (input: object) => (parsePublicArgs("bookings.createEnquiry", [input])[0] as { hall: unknown }).hall;
    expect(hallOf({ ...base, hall: "ground" })).toBe("ground");
    expect(hallOf({ ...base, hall: "basement" })).toBe("basement");
    expect(hallOf({ ...base, hall: null })).toBeNull();
    expect(hallOf(base)).toBeNull(); // a page opened before halls sends none: either hall
    expect(hallOf({ ...base, eventType: "rooms", hall: "ground" })).toBeNull();
    expect(hallOf({ ...base, eventType: "ठहरने के लिए कमरे", hall: "basement" })).toBeNull();
    for (const bad of ["terrace", "", 1, "GROUND"]) expect(() => hallOf({ ...base, hall: bad })).toThrow();
  });
  it("bookings.createEnquiry keeps rooms and nights for guest rooms only, within the limits", () => {
    const base = { date: "2099-01-01", slot: "full", name: "Ram", mobile: "9876543210", guests: 4, message: "" };
    const of = (input: object) => parsePublicArgs("bookings.createEnquiry", [input])[0];
    expect(of({ ...base, eventType: "rooms", rooms: 3, nights: 2 })).toMatchObject({ rooms: 3, nights: 2 });
    expect(of({ ...base, eventType: "rooms" })).toMatchObject({ rooms: null, nights: null }); // a page opened before they were sent
    expect(of({ ...base, eventType: "wedding", rooms: 3, nights: 2 })).toMatchObject({ rooms: null, nights: null });
    for (const bad of [{ rooms: 25, nights: 1 }, { rooms: 0, nights: 1 }, { rooms: 1, nights: 31 }, { rooms: 1.5, nights: 1 }]) {
      expect(() => of({ ...base, eventType: "rooms", ...bad })).toThrow();
    }
  });
  it("bookings.publicRooms is bounded like the hall calendar", () => {
    expect(parsePublicArgs("bookings.publicRooms", ["2026-12-01", "2027-02-28"])).toHaveLength(2);
    expect(() => parsePublicArgs("bookings.publicRooms", ["2026-12-01", "2027-12-01"])).toThrow();
  });
  it("the advance methods are admin-only, and the token methods are not callable from the browser", () => {
    for (const m of ["getRates", "setRates", "askAdvance", "verifyPayment", "rejectPayment", "pendingPaymentCount"] as const) {
      expect(RPC_METHODS[`bookings.${m}`]).toBe("admin");
    }
    expect(isRpcMethod("bookings.payView")).toBe(false);
    expect(isRpcMethod("bookings.submitPayment")).toBe(false);
  });
});
