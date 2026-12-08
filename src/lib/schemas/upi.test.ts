import { describe, expect, it } from "vitest";
import { UPI_ID_RE, upiMissing } from "./index";
import { upiLink } from "@/components/donate/UpiQr";

describe("UPI ID", () => {
  it("accepts name@bank and refuses anything else", () => {
    for (const ok of ["jatbhawan@sbi", "jat.bhawan-1@okhdfcbank", "98765432@ybl"]) expect(UPI_ID_RE.test(ok)).toBe(true);
    for (const bad of ["", "jatbhawan", "@sbi", "jat bhawan@sbi", "jat@", "jat@1bank", "a@b@c"]) expect(UPI_ID_RE.test(bad)).toBe(false);
  });

  it("donations are off only when manual UPI is on without an ID", () => {
    expect(upiMissing({ upiManual: true, upiId: "" })).toBe(true);
    expect(upiMissing({ upiManual: true, upiId: "  " })).toBe(true);
    expect(upiMissing({ upiManual: true, upiId: "jat@sbi" })).toBe(false);
    expect(upiMissing({ upiManual: false, upiId: "" })).toBe(false);
  });
});

describe("upiLink", () => {
  it("has pa, pn, am with two decimals, cu=INR and tn", () => {
    const link = upiLink({ upiId: "jatbhawan@sbi", payee: "Jat Bhawan Trust", note: "Jat Bhawan donation", amountRupees: 2100 });
    expect(link).toBe("upi://pay?pa=jatbhawan@sbi&pn=Jat%20Bhawan%20Trust&am=2100.00&cu=INR&tn=Jat%20Bhawan%20donation");
  });
  it("leaves am out without an amount", () => {
    expect(upiLink({ upiId: "a@sbi", payee: "T", note: "N" })).toBe("upi://pay?pa=a@sbi&pn=T&cu=INR&tn=N");
  });
});
