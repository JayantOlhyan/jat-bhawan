import "server-only";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

/**
 * Mukta (Devanagari + Latin). Verified: conjuncts (क्ष, श्र, द्ध, ज्ञ) and
 * matra placement shape correctly in react-pdf. Two families so mixed
 * Hindi/English text falls back per glyph.
 */
let done = false;
export function registerFonts() {
  if (done) return;
  done = true;
  const dir = path.join(process.cwd(), "node_modules", "@fontsource", "mukta", "files");
  Font.register({ family: "MuktaLatin", fonts: [{ src: path.join(dir, "mukta-latin-400-normal.woff") }, { src: path.join(dir, "mukta-latin-700-normal.woff"), fontWeight: 700 }] });
  Font.register({ family: "MuktaDeva", fonts: [{ src: path.join(dir, "mukta-devanagari-400-normal.woff") }, { src: path.join(dir, "mukta-devanagari-700-normal.woff"), fontWeight: 700 }] });
  Font.registerHyphenationCallback((word) => [word]); // never hyphenate names
}

export const FONT = ["MuktaLatin", "MuktaDeva"];
