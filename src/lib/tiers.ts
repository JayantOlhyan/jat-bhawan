import type { Tier } from "./data/types";

/** Highest tier whose minimum the amount meets. Tiers may be passed in any order. */
export function tierFor(amountPaise: number, tiers: readonly Tier[]): Tier | null {
  const sorted = [...tiers].sort((a, b) => b.minAmountPaise - a.minAmountPaise);
  return sorted.find((t) => amountPaise >= t.minAmountPaise) ?? null;
}

/** Tiers ordered for display (highest first). */
export function sortTiers(tiers: readonly Tier[]): Tier[] {
  return [...tiers].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * What a tier card says about its amount: "₹11,000+" for a tier with a minimum,
 * "below ₹11,000" for the ₹0 tier (from the next tier's minimum), or nothing.
 */
export type TierRange = { kind: "from"; paise: number } | { kind: "below"; paise: number } | { kind: "any" };

export function tierRange(tier: Tier, tiers: readonly Tier[]): TierRange {
  if (tier.minAmountPaise > 0) return { kind: "from", paise: tier.minAmountPaise };
  const next = Math.min(...tiers.map((t) => t.minAmountPaise).filter((p) => p > 0));
  return Number.isFinite(next) ? { kind: "below", paise: next } : { kind: "any" };
}
