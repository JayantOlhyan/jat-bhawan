import { describe, expect, it } from "vitest";
import { byPrintOrder, certificateHonour, certificateState, certificateVerifyPath, certificateWho } from "./certificate";
import { SEED_DONATIONS, SEED_TIERS } from "./data/seed";
import type { Donation } from "./data/types";
import { rupeesToPaise } from "./money";

const base: Donation = { ...SEED_DONATIONS[0], status: "verified", receiptNo: "JBN/2026-27/0001", donorName: "राजपाल", display: "full" };

describe("certificates", () => {
  it("go to every verified donation, however small", () => {
    expect(certificateState({ ...base, amountPaise: rupeesToPaise(1) } as Donation)).toBe("ok");
  });

  it("are never issued before verification or without a name", () => {
    expect(certificateState({ ...base, status: "pending", receiptNo: undefined })).toBe("none");
    expect(certificateState({ ...base, status: "failed" })).toBe("none");
    expect(certificateState({ ...base, donorName: "नाम उपलब्ध नहीं" })).toBe("none");
    expect(certificateState({ ...base, donorName: " " })).toBe("none");
  });

  it("show as void once the donation is voided", () => {
    expect(certificateState({ ...base, status: "void" })).toBe("void");
  });

  it("print the amount and tier, unless the donor hides the amount", () => {
    const d = { ...base, amountPaise: rupeesToPaise(11000) };
    expect(certificateHonour(d, SEED_TIERS)).toMatchObject({ amountPaise: rupeesToPaise(11000), tier: { id: "tier-supporter" } });
    expect(certificateHonour({ ...d, display: "hide_amount" }, SEED_TIERS)).toEqual({ amountPaise: null, tier: null });
  });

  it("print names as entered, never machine-spelt", () => {
    const d = { ...base, donorName: "Ram Singh", donorNameEn: undefined, donorVillage: "मित्राऊं", donorVillageEn: "Mitraon", donorFatherName: "" };
    expect(certificateWho(d, "hi")).toEqual({ name: "Ram Singh", father: "", village: "मित्राऊं" });
    expect(certificateWho(d, "en")).toEqual({ name: "Ram Singh", father: "", village: "Mitraon" });
  });

  it("point the QR at the receipt check", () => {
    expect(certificateVerifyPath("hi", "JBN/2026-27/0001")).toBe("/hi/verify/JBN/2026-27/0001");
    expect(certificateVerifyPath("en", "LIST-0235")).toBe("/en/verify/LIST-0235");
  });

  it("print the old register by number, then the rest by date", () => {
    const row = (id: string, p: Partial<Donation>): Donation => ({ ...base, id, isLegacy: false, ...p });
    const rows = [
      row("late", { donatedAt: "2026-12-02T00:00:00.000Z" }),
      row("r2", { isLegacy: true, registerNo: 2 }),
      row("early", { donatedAt: "2026-12-01T00:00:00.000Z" }),
      row("r1", { isLegacy: true, registerNo: 1 }),
    ];
    expect(rows.sort(byPrintOrder).map((d) => d.id)).toEqual(["r1", "r2", "early", "late"]);
  });
});
