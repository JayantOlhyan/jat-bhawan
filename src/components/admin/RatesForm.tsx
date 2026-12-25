"use client";

import { useState } from "react";
import { Field } from "@/components/ui/Field";
import { getRepos } from "@/lib/data";
import type { BookingRates } from "@/lib/data/types";

const str = (v: number | null, per = 1) => (v == null ? "" : String(v / per));

/** Number of guest rooms and the usual rents. Office-only: the public pages never show a rate. */
export function RatesForm({ rates }: { rates: BookingRates }) {
  const [v, setV] = useState({
    roomsTotal: String(rates.roomsTotal),
    hallFull: str(rates.hallFullPaise, 100),
    hallHalf: str(rates.hallHalfPaise, 100),
    roomNight: str(rates.roomNightPaise, 100),
    percent: str(rates.advancePercent),
  });
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const field = (k: keyof typeof v, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(p) => <input {...p} inputMode="numeric" className="field" value={v[k]} onChange={(e) => setV((o) => ({ ...o, [k]: e.target.value }))} />}
    </Field>
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // Empty = not set; otherwise a whole number of at least 1.
    const values = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() === "" ? null : /^\d{1,8}$/.test(x.trim()) ? Number(x) : NaN])) as Record<keyof typeof v, number | null>;
    if (Object.values(values).some((n) => n !== null && !(n >= 1))) return setState({ ok: false, text: "Use whole numbers, or leave a rate empty." });
    if (!values.roomsTotal || values.roomsTotal > 500) return setState({ ok: false, text: "Enter the number of guest rooms." });
    if ((values.percent ?? 1) > 100) return setState({ ok: false, text: "The advance is a percentage, at most 100." });
    const paise = (n: number | null) => (n === null ? null : n * 100);
    setState({ ok: true, text: "Saving…" });
    try {
      await getRepos().bookings.setRates({
        roomsTotal: values.roomsTotal, hallFullPaise: paise(values.hallFull), hallHalfPaise: paise(values.hallHalf),
        roomNightPaise: paise(values.roomNight), advancePercent: values.percent,
      });
      setState({ ok: true, text: "Saved." });
    } catch (err) {
      setState({ ok: false, text: String(err) });
    }
  };

  return (
    <form onSubmit={save} noValidate className="card grid gap-4 p-4 sm:grid-cols-2" data-testid="rates-form">
      <div className="sm:col-span-2">
        <h2 className="font-sans text-xl font-semibold">Hall and room rates</h2>
        <p className="mt-1 text-ink-soft">For the office only; the website never shows them. They fill in the rent and advance when you ask a customer to pay, and you can change both for each booking. Leave a rate empty if there is no fixed one.</p>
      </div>
      {field("hallFull", "Hall, full day (₹)")}
      {field("hallHalf", "Hall, morning or evening (₹)")}
      {field("roomNight", "One guest room, one night (₹)")}
      {field("percent", "Advance (% of the rent)")}
      {field("roomsTotal", "Number of guest rooms", "Bookings are refused above this number on any night.")}
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" className="btn btn-primary">Save rates</button>
        {state && <span role={state.ok ? "status" : "alert"} className={state.ok ? "font-semibold text-success" : "text-error"}>{state.text}</span>}
      </div>
    </form>
  );
}
