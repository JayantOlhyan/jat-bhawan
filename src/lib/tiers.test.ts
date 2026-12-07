import { describe, expect, it } from "vitest";
import type { Tier } from "./data/types";
import { tierRange } from "./tiers";

const tier = (id: string, min: number): Tier => ({ id, nameHi: id, nameEn: id, minAmountPaise: min, sortOrder: 0 });

describe("tierRange", () => {
  const tiers = [tier("donor", 0), tier("bronze", 11_000_00), tier("silver", 51_000_00)];
  it("a tier with a minimum reads from that minimum", () => {
    expect(tierRange(tiers[2], tiers)).toEqual({ kind: "from", paise: 51_000_00 });
  });
  it("the ₹0 tier reads below the next tier's minimum", () => {
    expect(tierRange(tiers[0], tiers)).toEqual({ kind: "below", paise: 11_000_00 });
    expect(tierRange(tiers[0], [tiers[0], tier("x", 5_100_00), tiers[2]])).toEqual({ kind: "below", paise: 5_100_00 });
  });
  it("a lone ₹0 tier says nothing about the amount", () => {
    expect(tierRange(tiers[0], [tiers[0]])).toEqual({ kind: "any" });
  });
});
