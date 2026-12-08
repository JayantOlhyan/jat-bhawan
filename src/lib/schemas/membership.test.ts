import { describe, expect, it } from "vitest";
import { membershipFormSchema } from ".";

const base = {
  planId: "plan-general", name: "Ram Singh", nameHi: "", fatherName: "Shyam Singh", gotra: "", village: "Kair",
  address: "Jharoda Road, Najafgarh", dob: "", mobile: "+91 98765 43210", email: "", proposerName: "", consentDisplay: true, consent: true as const, utr: "",
};

describe("membershipFormSchema", () => {
  it("accepts a free-plan application and normalises the mobile", () => {
    const r = membershipFormSchema({ needsUtr: false }).parse(base);
    expect(r.mobile).toBe("9876543210");
  });
  it("needs a 12-digit UTR when the fee is paid by UPI QR", () => {
    expect(membershipFormSchema({ needsUtr: true }).safeParse(base).success).toBe(false);
    expect(membershipFormSchema({ needsUtr: true }).safeParse({ ...base, utr: "412345678901" }).success).toBe(true);
  });
  it("refuses a missing declaration, a bad mobile and a bad date", () => {
    const s = membershipFormSchema({ needsUtr: false });
    expect(s.safeParse({ ...base, consent: false }).success).toBe(false);
    expect(s.safeParse({ ...base, mobile: "12345" }).success).toBe(false);
    expect(s.safeParse({ ...base, dob: "06/12/1990" }).success).toBe(false);
    expect(s.safeParse({ ...base, address: "" }).success).toBe(false);
  });
});
