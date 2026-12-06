"use client";

import { useState } from "react";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { Fund, Tier, TrustSettings } from "@/lib/data/types";
import { formatINR } from "@/lib/money";
import { isValidUpiId } from "@/lib/upi";
import { UpiPreview } from "./UpiPreview";
import { rupees, toPaise, useAction } from "./useAction";

export function SettingsAdmin() {
  const trust = useLiveQuery<TrustSettings | null>((r) => r.trust.get(), [], ["settings"], null);
  return (
    <div className="space-y-8">
      <h1 className="text-[2rem]">Settings</h1>
      {trust ? <TrustForm trust={trust} /> : <p className="text-ink-soft">Loading…</p>}
      <Funds />
      <Tiers />
    </div>
  );
}

function TrustForm({ trust }: { trust: TrustSettings }) {
  const [v, setV] = useState({ ...trust, pan: trust.pan ?? "", reg80gNo: trust.reg80gNo ?? "", reg80gValidTill: trust.reg80gValidTill ?? "", upiId: trust.upiId ?? "", bookingHoldMinutes: trust.bookingHoldMinutes ?? 15 });
  const { busy, run, banner } = useAction();
  const text = (k: "nameHi" | "nameEn" | "regNo" | "addressHi" | "addressEn" | "phone" | "email" | "pan" | "reg80gNo" | "receiptPrefix" | "upiId", label: string, hi = false) => (
    <div><label htmlFor={`ts-${k}`} className="field-label">{label}</label><input id={`ts-${k}`} lang={hi ? "hi" : undefined} className="field" value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>
  );
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-[1.5rem]">Trust details (receipts, footer, contact page)</h2>
      {banner}
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(() => getRepos().trust.update({ ...v, upiId: v.upiId.trim() || undefined, pan: v.pan.toUpperCase().trim() || undefined }), "Settings saved."); }}>
        {text("nameHi", "Trust name (Hindi)", true)}
        {text("nameEn", "Trust name (English)")}
        {text("regNo", "Registration number")}
        {text("pan", "Trust PAN (not shown publicly)")}
        <div><label htmlFor="ts-ah" className="field-label">Address (Hindi)</label><textarea id="ts-ah" lang="hi" rows={2} className="field" value={v.addressHi} onChange={(e) => setV({ ...v, addressHi: e.target.value })} /></div>
        <div><label htmlFor="ts-ae" className="field-label">Address (English)</label><textarea id="ts-ae" rows={2} className="field" value={v.addressEn} onChange={(e) => setV({ ...v, addressEn: e.target.value })} /></div>
        {text("phone", "Office phone / WhatsApp")}
        {text("email", "Office email")}
        <label className="flex items-center gap-2"><input type="checkbox" checked={v.has80g} onChange={(e) => setV({ ...v, has80g: e.target.checked })} /> Trust has 80G registration (shows the tax line on receipts and asks donors for PAN)</label>
        <span />
        {v.has80g && text("reg80gNo", "80G registration number")}
        {v.has80g && <div><label htmlFor="ts-80v" className="field-label">80G valid till</label><input id="ts-80v" type="date" className="field" value={v.reg80gValidTill} onChange={(e) => setV({ ...v, reg80gValidTill: e.target.value })} /></div>}
        {text("receiptPrefix", "Receipt number prefix (e.g. JBN)")}
        <div>
          {text("upiId", "Trust UPI ID (must be the trust's own bank account, not a personal ID)")}
          {v.upiId.trim() && !isValidUpiId(v.upiId) && <p className="mt-1 text-[0.9rem] text-error">This does not look like a UPI ID (expected name@bank).</p>}
        </div>
        <div><label htmlFor="ts-gw" className="field-label">Online payments</label>
          <select id="ts-gw" className="field" value={v.gatewayMode ?? "upi_manual"} onChange={(e) => setV({ ...v, gatewayMode: e.target.value as TrustSettings["gatewayMode"] })}>
            <option value="upi_manual">UPI QR + office verifies (until Razorpay is live)</option>
            <option value="razorpay" disabled>Razorpay (after setup)</option>
          </select></div>
        <div><label htmlFor="ts-hold" className="field-label">Booking hold while paying (minutes)</label><input id="ts-hold" type="number" min={5} max={60} className="field" value={v.bookingHoldMinutes} onChange={(e) => setV({ ...v, bookingHoldMinutes: Number(e.target.value) })} /></div>
        <div className="sm:col-span-2"><UpiPreview upiId={v.upiId} payeeName={v.nameEn} /></div>
        <div className="sm:col-span-2"><button type="submit" className="btn btn-primary" disabled={busy || (!!v.upiId.trim() && !isValidUpiId(v.upiId))}>{busy ? "Saving…" : "Save settings"}</button></div>
      </form>
    </section>
  );
}

function Funds() {
  const funds = useLiveQuery<Fund[] | null>((r) => r.funds.list(), [], ["settings"], null);
  const [draft, setDraft] = useState<{ id: string | null; nameHi: string; nameEn: string; sortOrder: string }>({ id: null, nameHi: "", nameEn: "", sortOrder: "10" });
  const { busy, run, banner } = useAction();
  if (!funds) return null;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-[1.5rem]">Donation funds</h2>
      {banner}
      <ul className="divide-y divide-line">
        {funds.map((f) => (
          <li key={f.id} className="flex items-center justify-between py-2">
            <span>{f.nameEn} <span lang="hi" className="text-ink-soft">{f.nameHi}</span></span>
            <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={() => setDraft({ id: f.id, nameHi: f.nameHi, nameEn: f.nameEn, sortOrder: String(f.sortOrder) })}>Edit</button>
          </li>
        ))}
      </ul>
      <form className="grid gap-3 sm:grid-cols-4" onSubmit={async (e) => {
        e.preventDefault();
        const existing = funds.find((f) => f.id === draft.id);
        const slug = existing?.slug ?? draft.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        if (await run(() => getRepos().admin.saveFund(draft.id, { slug, nameHi: draft.nameHi.trim(), nameEn: draft.nameEn.trim(), sortOrder: Number(draft.sortOrder) || 0 }), "Fund saved.")) setDraft({ id: null, nameHi: "", nameEn: "", sortOrder: "10" });
      }}>
        <div><label htmlFor="fd-hi" className="field-label">Name (Hindi)</label><input id="fd-hi" lang="hi" className="field" value={draft.nameHi} onChange={(e) => setDraft({ ...draft, nameHi: e.target.value })} /></div>
        <div><label htmlFor="fd-en" className="field-label">Name (English)</label><input id="fd-en" className="field" value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} /></div>
        <div><label htmlFor="fd-o" className="field-label">Order</label><input id="fd-o" type="number" className="field" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })} /></div>
        <div className="flex items-end gap-2"><button type="submit" className="btn btn-primary" disabled={busy || !draft.nameHi || !draft.nameEn}>{draft.id ? "Save" : "Add fund"}</button>{draft.id && <button type="button" className="btn btn-quiet" onClick={() => setDraft({ id: null, nameHi: "", nameEn: "", sortOrder: "10" })}>Cancel</button>}</div>
      </form>
    </section>
  );
}

function Tiers() {
  const tiers = useLiveQuery<Tier[] | null>((r) => r.tiers.list(), [], ["settings"], null);
  const [draft, setDraft] = useState<{ id: string | null; nameHi: string; nameEn: string; min: string; sortOrder: string }>({ id: null, nameHi: "", nameEn: "", min: "", sortOrder: "10" });
  const { busy, run, banner } = useAction();
  if (!tiers) return null;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-[1.5rem]">Donor wall tiers</h2>
      <p className="text-ink-soft">A donation shows in the highest tier whose minimum it meets.</p>
      {banner}
      <ul className="divide-y divide-line">
        {[...tiers].sort((a, b) => a.sortOrder - b.sortOrder).map((t) => (
          <li key={t.id} className="flex items-center justify-between py-2">
            <span>{t.nameEn} <span lang="hi" className="text-ink-soft">{t.nameHi}</span> · from {formatINR(t.minAmountPaise)}</span>
            <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={() => setDraft({ id: t.id, nameHi: t.nameHi, nameEn: t.nameEn, min: rupees(t.minAmountPaise), sortOrder: String(t.sortOrder) })}>Edit</button>
          </li>
        ))}
      </ul>
      <form className="grid gap-3 sm:grid-cols-5" onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => getRepos().admin.saveTier(draft.id, { nameHi: draft.nameHi.trim(), nameEn: draft.nameEn.trim(), minAmountPaise: toPaise(draft.min), sortOrder: Number(draft.sortOrder) || 0 }), "Tier saved.")) setDraft({ id: null, nameHi: "", nameEn: "", min: "", sortOrder: "10" });
      }}>
        <div><label htmlFor="tr-hi" className="field-label">Name (Hindi)</label><input id="tr-hi" lang="hi" className="field" value={draft.nameHi} onChange={(e) => setDraft({ ...draft, nameHi: e.target.value })} /></div>
        <div><label htmlFor="tr-en" className="field-label">Name (English)</label><input id="tr-en" className="field" value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} /></div>
        <div><label htmlFor="tr-min" className="field-label">From (₹)</label><input id="tr-min" type="number" min={0} className="field" value={draft.min} onChange={(e) => setDraft({ ...draft, min: e.target.value })} /></div>
        <div><label htmlFor="tr-o" className="field-label">Order (1 = top)</label><input id="tr-o" type="number" className="field" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })} /></div>
        <div className="flex items-end gap-2"><button type="submit" className="btn btn-primary" disabled={busy || !draft.nameHi || !draft.nameEn || draft.min === ""}>{draft.id ? "Save" : "Add tier"}</button></div>
      </form>
    </section>
  );
}
