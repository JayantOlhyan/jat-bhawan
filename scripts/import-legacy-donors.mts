/**
 * Imports the printed donor list (scripts/data/legacy-donors.tsv) as verified
 * "legacy" donations to the General Fund.
 *  - receipt_no is LIST-0235 etc. (the printed list number), so the real
 *    JBN/FY/#### receipt sequence is untouched;
 *  - all are dated 1 Apr 2025 (the list has no dates), a few seconds apart so
 *    the wall keeps the printed order;
 *  - each row carries is_legacy and its register_no; the database allows one
 *    row per register number (migration 0012), and rows already there are
 *    skipped, so it is safe to rerun or to run with a longer list later.
 *
 * Run: npx tsx --env-file=.env.local scripts/import-legacy-donors.mts
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
const db = createClient(url, key, { auth: { persistSession: false } });

const BASE = Date.parse("2025-04-01T12:00:00+05:30");
const lines = readFileSync(new URL("./data/legacy-donors.tsv", import.meta.url), "utf8").trim().split("\n").slice(1);

const rows = lines.map((line) => {
  const [no, name, village, amount] = line.split("\t");
  const n = Number(no);
  const rupees = Number(amount);
  if (!Number.isInteger(n) || !Number.isInteger(rupees) || rupees <= 0) throw new Error(`Bad line: ${line}`);
  const at = new Date(BASE - n * 1000).toISOString();
  return {
    fund_id: "fund-general",
    amount_paise: rupees * 100,
    donor_name: name.trim() || "नाम उपलब्ध नहीं",
    donor_village: village.trim(),
    donor_mobile: "",
    display: name.trim() ? "full" : "anonymous",
    source: "legacy",
    is_legacy: true,
    register_no: n,
    status: "verified",
    receipt_no: `LIST-${String(n).padStart(4, "0")}`,
    payment_ref: `Donor list no. ${n}`,
    donated_at: at,
    verified_at: at,
  };
});

const nos = rows.map((r) => r.register_no);
if (new Set(nos).size !== nos.length) throw new Error("The list repeats a register number");
const { data: existing, error } = await db.from("donations").select("register_no").in("register_no", nos);
if (error) throw new Error(error.message);
const have = new Set((existing ?? []).map((r) => r.register_no));
const fresh = rows.filter((r) => !have.has(r.register_no));

if (fresh.length) {
  // ignoreDuplicates: a row added by a concurrent run is skipped, not doubled.
  const { error: e } = await db.from("donations").upsert(fresh, { onConflict: "register_no", ignoreDuplicates: true });
  if (e) throw new Error(e.message);
}
const total = fresh.reduce((s, r) => s + r.amount_paise, 0) / 100;
console.log(`Inserted ${fresh.length}, skipped ${rows.length - fresh.length} already present. New total ₹${total.toLocaleString("en-IN")}.`);
