"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { BookingSlot, Rate, Resource } from "@/lib/data/types";
import { formatINR } from "@/lib/money";
import { PhotoPicker } from "./PhotoPicker";
import { lines, rupees, toPaise, useAction } from "./useAction";

const SLOT_LABEL: Record<BookingSlot, string> = { full: "Full day", morning: "Morning", evening: "Evening", night: "Per night" };

export function HallsAdmin() {
  const resources = useLiveQuery<Resource[] | null>((r) => r.resources.list(), [], ["resources"], null);
  const [editing, setEditing] = useState<Resource | "hall" | "room" | null>(null);
  const [ratesFor, setRatesFor] = useState<Resource | null>(null);
  if (!resources) return <p className="text-ink-soft">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Halls & rooms</h1>
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setEditing("hall")}>Add hall</button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing("room")}>Add room type</button>
        </div>
      </div>
      <p className="text-ink-soft">Everything here shows on the public Hall and Rooms pages. Set rates so visitors see prices and the system can calculate totals and advances.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {resources.map((r) => (
          <article key={r.id} className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
            {r.photos[0] ? <img src={r.photos[0]} alt="" className="aspect-[3/1] w-full object-cover" /> : <div className="aspect-[3/1] bg-sand" />}
            <div className="space-y-1 p-4">
              <p className="text-[0.85rem] uppercase tracking-wide text-ink-soft">{r.kind === "hall" ? "Hall" : `Room type · ${r.units} rooms`}{r.isActive ? "" : " · HIDDEN"}</p>
              <h2 className="text-[1.4rem]">{r.nameEn} <span className="text-ink-soft" lang="hi">{r.nameHi}</span></h2>
              <p className="text-ink-soft">{r.capacity ? `${r.capacity} ${r.kind === "hall" ? "guests" : "persons per room"}` : "Capacity not set"} · {r.photos.length} photos</p>
              <div className="flex gap-2 pt-2">
                <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => setEditing(r)}>Edit details & photos</button>
                <button type="button" className="btn btn-quiet min-h-10 px-3" onClick={() => setRatesFor(r)}>Rates</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <Modal open={editing !== null} title={typeof editing === "string" ? `Add ${editing === "hall" ? "hall" : "room type"}` : "Edit"} onClose={() => setEditing(null)} wide>
        {editing !== null && <ResourceForm resource={typeof editing === "string" ? null : editing} kind={typeof editing === "string" ? editing : editing.kind} onDone={() => setEditing(null)} />}
      </Modal>
      <Modal open={ratesFor !== null} title={ratesFor ? `Rates: ${ratesFor.nameEn}` : ""} onClose={() => setRatesFor(null)} wide>
        {ratesFor && <RatesEditor resource={ratesFor} />}
      </Modal>
    </div>
  );
}

function ResourceForm({ resource, kind, onDone }: { resource: Resource | null; kind: "hall" | "room"; onDone: () => void }) {
  const r = resource;
  const [v, setV] = useState({
    nameEn: r?.nameEn ?? "", nameHi: r?.nameHi ?? "", slug: r?.slug ?? "", capacity: String(r?.capacity ?? ""), units: String(r?.units ?? 1),
    descriptionEn: r?.descriptionEn ?? "", descriptionHi: r?.descriptionHi ?? "", facilitiesEn: (r?.facilitiesEn ?? []).join("\n"),
    facilitiesHi: (r?.facilitiesHi ?? []).join("\n"), rulesEn: r?.rulesEn ?? "", rulesHi: r?.rulesHi ?? "", isActive: r?.isActive ?? true,
    sortOrder: String(r?.sortOrder ?? 10), photos: r?.photos ?? [],
  });
  const { busy, run, banner } = useAction();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = (v.slug || v.nameEn).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const ok = await run(() => getRepos().resources.save(r?.id ?? null, {
      kind, slug, nameEn: v.nameEn.trim(), nameHi: v.nameHi.trim(), capacity: v.capacity ? Number(v.capacity) : undefined,
      units: kind === "hall" ? 1 : Math.max(1, Number(v.units) || 1), descriptionEn: v.descriptionEn || undefined, descriptionHi: v.descriptionHi || undefined,
      facilitiesEn: lines(v.facilitiesEn), facilitiesHi: lines(v.facilitiesHi), rulesEn: v.rulesEn || undefined, rulesHi: v.rulesHi || undefined,
      isActive: v.isActive, sortOrder: Number(v.sortOrder) || 0, photos: v.photos,
    }));
    if (ok) onDone();
  };

  const field = (k: keyof typeof v, label: string, opts: { area?: boolean; hi?: boolean; type?: string } = {}) => (
    <div>
      <label htmlFor={`rf-${k}`} className="field-label">{label}</label>
      {opts.area
        ? <textarea id={`rf-${k}`} rows={3} className="field" lang={opts.hi ? "hi" : undefined} value={String(v[k])} onChange={set(k)} />
        : <input id={`rf-${k}`} type={opts.type ?? "text"} className="field" lang={opts.hi ? "hi" : undefined} value={String(v[k])} onChange={set(k)} />}
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-4">
      {banner}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("nameEn", "Name (English) *")}
        {field("nameHi", "Name (Hindi) *", { hi: true })}
        {field("capacity", kind === "hall" ? "Capacity (guests)" : "Persons per room", { type: "number" })}
        {kind === "room" ? field("units", "Number of rooms of this type *", { type: "number" }) : field("slug", "Web address part (optional)")}
        {field("descriptionEn", "Description (English)", { area: true })}
        {field("descriptionHi", "Description (Hindi)", { area: true, hi: true })}
        {field("facilitiesEn", "Facilities (English), one per line", { area: true })}
        {field("facilitiesHi", "Facilities (Hindi), one per line", { area: true, hi: true })}
        {field("rulesEn", "Rules (English)", { area: true })}
        {field("rulesHi", "Rules (Hindi)", { area: true, hi: true })}
        {field("sortOrder", "Display order", { type: "number" })}
        <label className="flex items-center gap-2 pt-7"><input type="checkbox" checked={v.isActive} onChange={(e) => setV((o) => ({ ...o, isActive: e.target.checked }))} /> Show on the website and allow bookings</label>
      </div>
      <div>
        <p className="field-label">Photos (first one is the cover)</p>
        <PhotoPicker value={v.photos} onChange={(photos) => setV((o) => ({ ...o, photos }))} folder={kind === "hall" ? "halls" : "rooms"} />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={busy || v.nameEn.trim().length < 2 || v.nameHi.trim().length < 2}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function RatesEditor({ resource }: { resource: Resource }) {
  const rates = useLiveQuery<Rate[] | null>((r) => r.resources.rates(resource.id), [resource.id], ["resources"], null);
  const slots: BookingSlot[] = resource.kind === "hall" ? ["full", "morning", "evening"] : ["night"];
  const blank = { slot: slots[0], amount: "", advance: resource.kind === "hall" ? "50" : "100", deposit: "0", validFrom: "", validTo: "", labelEn: "", labelHi: "" };
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const { busy, run, banner } = useAction();
  if (!rates) return <p className="text-ink-soft">Loading…</p>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(() => getRepos().resources.saveRate(editingId, {
      resourceId: resource.id, slot: form.slot, amountPaise: toPaise(form.amount), advancePercent: Math.min(100, Math.max(0, Number(form.advance) || 0)),
      depositPaise: toPaise(form.deposit), validFrom: form.validFrom || undefined, validTo: form.validTo || undefined,
      labelEn: form.labelEn || undefined, labelHi: form.labelHi || undefined,
    }), "Rate saved.");
    if (ok) { setForm(blank); setEditingId(null); }
  };

  return (
    <div className="space-y-4">
      {banner}
      <table className="w-full text-left">
        <thead className="border-b border-line"><tr>{["Slot", "Rate", "Advance", "Deposit", "Valid", ""].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
        <tbody>
          {rates.length === 0 && <tr><td colSpan={6} className="px-2 py-3 text-ink-soft">No rates yet. Visitors will be asked to contact the office for the price.</td></tr>}
          {rates.map((x) => (
            <tr key={x.id} className="border-b border-line/60">
              <td className="px-2 py-1">{SLOT_LABEL[x.slot]}{x.labelEn ? ` (${x.labelEn})` : ""}</td>
              <td className="px-2 py-1 tabular-nums">{formatINR(x.amountPaise)}</td>
              <td className="px-2 py-1">{x.advancePercent}%</td>
              <td className="px-2 py-1 tabular-nums">{formatINR(x.depositPaise)}</td>
              <td className="px-2 py-1">{x.validFrom || x.validTo ? `${x.validFrom ?? "…"} → ${x.validTo ?? "…"}` : "Always"}</td>
              <td className="flex gap-1 px-2 py-1">
                <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={() => { setEditingId(x.id); setForm({ slot: x.slot, amount: rupees(x.amountPaise), advance: String(x.advancePercent), deposit: rupees(x.depositPaise), validFrom: x.validFrom ?? "", validTo: x.validTo ?? "", labelEn: x.labelEn ?? "", labelHi: x.labelHi ?? "" }); }}>Edit</button>
                <button type="button" className="btn btn-quiet min-h-9 px-2 text-error" onClick={() => { if (window.confirm("Delete this rate?")) void run(() => getRepos().resources.deleteRate(x.id), "Rate deleted."); }}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form onSubmit={save} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-4">
        <p className="font-semibold sm:col-span-4">{editingId ? "Edit rate" : "Add rate"}</p>
        <div><label htmlFor="rt-slot" className="field-label">Slot</label>
          <select id="rt-slot" className="field" value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value as BookingSlot })}>{slots.map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}</select></div>
        <div><label htmlFor="rt-amt" className="field-label">Rate (₹)</label><input id="rt-amt" type="number" min={0} className="field" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
        <div><label htmlFor="rt-adv" className="field-label">Advance %</label><input id="rt-adv" type="number" min={0} max={100} className="field" value={form.advance} onChange={(e) => setForm({ ...form, advance: e.target.value })} /></div>
        <div><label htmlFor="rt-dep" className="field-label">Deposit (₹)</label><input id="rt-dep" type="number" min={0} className="field" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })} /></div>
        <div><label htmlFor="rt-from" className="field-label">Season from (optional)</label><input id="rt-from" type="date" className="field" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} /></div>
        <div><label htmlFor="rt-to" className="field-label">Season to</label><input id="rt-to" type="date" className="field" value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} /></div>
        <div><label htmlFor="rt-len" className="field-label">Label (English)</label><input id="rt-len" className="field" placeholder="e.g. Wedding season" value={form.labelEn} onChange={(e) => setForm({ ...form, labelEn: e.target.value })} /></div>
        <div><label htmlFor="rt-lhi" className="field-label">Label (Hindi)</label><input id="rt-lhi" lang="hi" className="field" value={form.labelHi} onChange={(e) => setForm({ ...form, labelHi: e.target.value })} /></div>
        <div className="flex gap-2 sm:col-span-4">
          <button type="submit" className="btn btn-primary" disabled={busy || !form.amount}>{editingId ? "Save rate" : "Add rate"}</button>
          {editingId && <button type="button" className="btn btn-quiet" onClick={() => { setEditingId(null); setForm(blank); }}>Cancel</button>}
        </div>
      </form>
    </div>
  );
}
