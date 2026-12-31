import { describe, expect, it } from "vitest";
import { officePhone, officeWhatsApp } from "./contacts";
import type { Booking, BookingPayment } from "./data/types";
import { holdDeadline, isHeld, timeLeft } from "./holds";
import { donationFormSchema, MAX_ONLINE_DONATION_RUPEES } from "./schemas";

const NOW = Date.parse("2027-01-01T00:00:00Z");
const b = (patch: Partial<Booking>) => ({ status: "tentative", holdExpiresAt: "2027-01-01T05:00:00.000Z", ...patch }) as Booking;
const payment = (status: BookingPayment["status"]) => [{ status } as BookingPayment];

describe("slot holds", () => {
  it("runs out by the clock", () => {
    expect(isHeld(b({}), NOW)).toBe(true);
    expect(isHeld(b({}), NOW + 5 * 3_600_000)).toBe(false);
    expect(isHeld(b({ holdExpiresAt: null }), NOW)).toBe(false);
    expect(isHeld(b({ status: "enquiry" }), NOW)).toBe(false);
  });
  it("does not run out while a payment is being checked or once an advance is in", () => {
    const late = NOW + 99 * 3_600_000;
    expect(isHeld(b({ payments: payment("pending") }), late)).toBe(true);
    expect(isHeld(b({ payments: payment("rejected") }), late)).toBe(false);
    expect(isHeld(b({ advancePaise: 100 }), late)).toBe(true);
    expect(holdDeadline(b({ payments: payment("pending") }))).toBeNull();
    expect(holdDeadline(b({}))).toBe("2027-01-01T05:00:00.000Z");
  });
  it("counts down to nothing", () => {
    expect(timeLeft("2027-01-01T05:00:00.000Z", NOW + 1000)).toEqual({ h: 4, m: 59, s: 59 });
    expect(timeLeft("2027-01-01T05:00:00.000Z", NOW + 5 * 3_600_000)).toBeNull();
  });
});

describe("online donation limit", () => {
  const amount = donationFormSchema({ has80g: false, upiManual: false }).shape.amountRupees;
  it("takes exactly one lakh and nothing above it", () => {
    expect(MAX_ONLINE_DONATION_RUPEES).toBe(100000);
    expect(amount.safeParse(100000).success).toBe(true);
    expect(amount.safeParse(100001).success).toBe(false);
  });
  it("office number: Admin → Settings, else the first contact person, else none", () => {
    const contact = { name: "", nameHi: "", postHi: "कोषाध्यक्ष", postEn: "Treasurer", phone: "9876543210" };
    expect(officePhone({ phone: "9811111111", contact })).toBe("9811111111");
    expect(officePhone({ phone: "98XXXXXX00", contact })).toBe("9876543210");
    expect(officePhone({ phone: "" })).toBe("");
    expect(officeWhatsApp({ phone: "", whatsapp: "9822222222", contact })).toBe("9822222222");
    expect(officeWhatsApp({ phone: "", contact })).toBe("9876543210");
  });
});
