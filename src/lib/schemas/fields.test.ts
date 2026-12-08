import { describe, expect, it } from "vitest";
import { donationFormSchema, membershipFormSchema } from ".";

const messageFor = (r: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }, field: string) =>
  r.error?.issues.find((i) => i.path[0] === field)?.message;

describe("each name field has its own message", () => {
  it("donation form: father's name and village are not called 'name'", () => {
    const r = donationFormSchema({ has80g: false, upiManual: false }).safeParse({
      fundId: "fund-general", amountRupees: 1100, donorName: "", donorFatherName: "", donorVillage: "x",
      donorMobile: "9876543210", display: "full", consent: true,
    });
    expect(messageFor(r, "donorName")).toBe("name");
    expect(messageFor(r, "donorFatherName")).toBe("fatherName");
    expect(messageFor(r, "donorVillage")).toBe("village");
  });
  it("membership form: the same", () => {
    const r = membershipFormSchema({ needsUtr: false }).safeParse({ planId: "p", name: "Ram", fatherName: " ", village: "", mobile: "9876543210", consentDisplay: true });
    expect(messageFor(r, "fatherName")).toBe("fatherName");
    expect(messageFor(r, "village")).toBe("village");
  });
});
