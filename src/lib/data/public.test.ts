import { describe, expect, it } from "vitest";
import { isGapFree } from "../receipt";
import { toPublicDonation } from "./public";
import { SEED_DONATIONS, SEED_TIERS } from "./seed";
import type { Donation } from "./types";

const base: Donation = {
  id: "d1",
  fundId: "fund-general",
  amountPaise: 2100000,
  donorName: "Ramesh Dahiya",
  donorFatherName: "Sh. Ram Kishan",
  donorVillage: "Kair",
  donorMobile: "98XXXXXX01",
  donorEmail: "r@example.com",
  display: "full",
  source: "online",
  status: "verified",
  receiptNo: "JBN/2026-27/0001",
  donatedAt: "2026-11-01T06:00:00.000Z",
};

describe("public projection", () => {
  it("never exposes mobile, email, PAN or receipt", () => {
    const p = toPublicDonation({ ...base, donorPan: "ABCDE1234F" }, SEED_TIERS)!;
    const json = JSON.stringify(p);
    expect(json).not.toContain("98XXXXXX01");
    expect(json).not.toContain("r@example.com");
    expect(json).not.toContain("ABCDE1234F");
    expect(json).not.toContain("JBN/");
    expect(p.tierId).toBe("tier-benefactor");
  });
  it("hides the donor for anonymous", () => {
    const p = toPublicDonation({ ...base, display: "anonymous", donorNameEn: "Ramesh Dahiya", donorVillageEn: "Kair" }, SEED_TIERS)!;
    expect(p.anonymous).toBe(true);
    expect(p.donorName).toBeNull();
    expect(p.donorVillage).toBeNull();
    expect(p.donorNameEn).toBeNull();
    expect(p.donorVillageEn).toBeNull();
    expect(p.amountPaise).toBe(2100000);
  });
  it("carries the legacy flag, and nothing else about the register", () => {
    expect(toPublicDonation(base, SEED_TIERS)!.legacy).toBe(false);
    const p = toPublicDonation({ ...base, source: "legacy", isLegacy: true, registerNo: 235 }, SEED_TIERS)!;
    expect(p.legacy).toBe(true);
    expect(JSON.stringify(p)).not.toContain("235");
  });
  it("hides amount and tier for hide_amount", () => {
    const p = toPublicDonation({ ...base, display: "hide_amount" }, SEED_TIERS)!;
    expect(p.amountPaise).toBeNull();
    expect(p.tierId).toBeNull();
    expect(p.donorName).toBe("Ramesh Dahiya");
  });
  it.each(["created", "pending", "failed", "void"] as const)("drops %s donations", (status) => {
    expect(toPublicDonation({ ...base, status }, SEED_TIERS)).toBeNull();
  });
});

describe("sample seed", () => {
  it("has ~120 donations, some never public", () => {
    expect(SEED_DONATIONS.length).toBe(120);
    const hidden = SEED_DONATIONS.filter((d) => d.status !== "verified");
    expect(hidden.length).toBeGreaterThanOrEqual(8);
    for (const d of hidden) expect(toPublicDonation(d, SEED_TIERS)).toBeNull();
  });
  it("seed receipt numbers are gap-free per FY", () => {
    const issued = SEED_DONATIONS.flatMap((d) => (d.receiptNo ? [d.receiptNo] : []));
    for (const fy of ["2025-26", "2026-27"]) expect(isGapFree("JBN", fy, issued)).toBe(true);
  });
});
