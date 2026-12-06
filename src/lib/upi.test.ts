import { describe, expect, it } from "vitest";
import { isValidUpiId, upiPayLink, UTR_PATTERN } from "./upi";

describe("upi", () => {
  it("validates UPI IDs", () => {
    expect(isValidUpiId("jatbhawan@sbi")).toBe(true);
    expect(isValidUpiId("jat.bhawan-najafgarh@okhdfcbank")).toBe(true);
    expect(isValidUpiId("")).toBe(false);
    expect(isValidUpiId(undefined)).toBe(false);
    expect(isValidUpiId("no-at-sign")).toBe(false);
    expect(isValidUpiId("a b@sbi")).toBe(false);
  });

  it("builds a upi://pay link with amount and no '+' for spaces", () => {
    const link = upiPayLink({ upiId: "jatbhawan@sbi", payeeName: "Jat Bhawan Trust", amountRupees: 2100, note: "Donation Bhawan" });
    expect(link.startsWith("upi://pay?")).toBe(true);
    const q = new URLSearchParams(link.slice("upi://pay?".length));
    expect(q.get("pa")).toBe("jatbhawan@sbi");
    expect(q.get("pn")).toBe("Jat Bhawan Trust");
    expect(q.get("am")).toBe("2100.00");
    expect(q.get("cu")).toBe("INR");
    expect(link).not.toContain("+");
    expect(link).toContain("pa=jatbhawan@sbi");
  });

  it("leaves the amount out when it is not a positive whole number", () => {
    const q = new URLSearchParams(upiPayLink({ upiId: "a@sbi", payeeName: "T", amountRupees: 0 }).slice(10));
    expect(q.has("am")).toBe(false);
  });

  it("checks 12-digit UTRs", () => {
    expect(UTR_PATTERN.test("412345678901")).toBe(true);
    expect(UTR_PATTERN.test("41234567890")).toBe(false);
    expect(UTR_PATTERN.test("41234567890a")).toBe(false);
  });
});
