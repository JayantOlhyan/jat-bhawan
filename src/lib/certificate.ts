import type { Donation, Tier } from "./data/types";
import { tierFor } from "./tiers";

/** The importer's stand-in for a register entry with no name (scripts/import-legacy-donors.mts). */
const NO_NAME = "नाम उपलब्ध नहीं";

/**
 * Whether a donation gets an honour certificate. Every verified donation does,
 * whatever its size; a voided one keeps its page, stamped void, so an old print
 * can be checked. A register entry with no name has nobody to honour.
 */
export function certificateState(d: Pick<Donation, "status" | "receiptNo" | "donorName">): "ok" | "void" | "none" {
  if (!d.receiptNo || !d.donorName.trim() || d.donorName.trim() === NO_NAME) return "none";
  if (d.status === "verified") return "ok";
  return d.status === "void" ? "void" : "none";
}

/**
 * The amount and tier a certificate may print. It is made to be hung on a wall,
 * so a donor who asked to hide the amount gets neither (the tier reveals its range).
 */
export function certificateHonour(d: Pick<Donation, "display" | "amountPaise">, tiers: readonly Tier[]): { amountPaise: number | null; tier: Tier | null } {
  if (d.display === "hide_amount") return { amountPaise: null, tier: null };
  return { amountPaise: d.amountPaise, tier: tierFor(d.amountPaise, tiers) };
}

/**
 * The names to print: as the office entered them, or its own English spelling on
 * an English certificate. Never the automatic transliteration other pages use: it
 * guesses, and a misspelt name on a framed certificate cannot be taken back.
 */
export function certificateWho(
  d: Pick<Donation, "donorName" | "donorNameEn" | "donorFatherName" | "donorVillage" | "donorVillageEn">,
  locale: "hi" | "en",
): { name: string; father: string; village: string } {
  const own = (entered: string, english?: string) => ((locale === "en" && english?.trim()) || entered || "").trim();
  return { name: own(d.donorName, d.donorNameEn), father: own(d.donorFatherName), village: own(d.donorVillage, d.donorVillageEn) };
}

/** Where the QR points: the public check of the receipt behind the certificate. */
export function certificateVerifyPath(locale: "hi" | "en", receiptNo: string): string {
  return `/${locale}/verify/${receiptNo.split("/").map(encodeURIComponent).join("/")}`;
}

/** Certificates per bulk-print page: a browser handles this many A4 sheets comfortably. */
export const PRINT_BATCH = 50;

/** Print order: the printed register by its number, then the rest by date. */
export function byPrintOrder(a: Donation, b: Donation): number {
  if (!!a.isLegacy !== !!b.isLegacy) return a.isLegacy ? -1 : 1;
  if (a.isLegacy) return (a.registerNo ?? 0) - (b.registerNo ?? 0);
  return a.donatedAt.localeCompare(b.donatedAt);
}
