import { Mukta, Tiro_Devanagari_Hindi } from "next/font/google";

/**
 * Mukta carries body and UI text in both scripts, in two weights only (400 and
 * 600: medium falls back to regular, bold to semibold) to keep the font bytes down. Tiro Devanagari Hindi is
 * for H1 and H2 only (it has a Latin set too, so English pages match).
 *
 * Only Mukta is preloaded. Preloading Tiro too made six font files compete
 * with the homepage photo on phones (LCP 2.8 s against 2.1 s without it, in
 * throttled Lighthouse); headings now start in the size-matched serif
 * fallback and swap to Tiro a moment later, with no layout shift measured.
 * Not preloading Mukta as well was faster again (1.7 s) but shifted Hindi
 * body text when the font arrived (CLS 0.02 against 0).
 */
export const body = Mukta({
  subsets: ["devanagari", "latin"],
  weight: ["400", "600"],
  variable: "--font-mukta",
  display: "swap",
});

export const heading = Tiro_Devanagari_Hindi({
  subsets: ["devanagari", "latin"],
  weight: "400",
  variable: "--font-tiro",
  display: "swap",
  preload: false,
});

export const fontVariables = `${body.variable} ${heading.variable}`;
