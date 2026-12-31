"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/ui/Field";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { BookingRates, Fund, Tier, TrustSettings } from "@/lib/data/types";
import { formatINR } from "@/lib/money";
import { UPI_ID_RE, upiMissing } from "@/lib/schemas";
import { DeleteButton } from "./parts";
import { RatesForm } from "./RatesForm";

/** Trust details, payment mode, receipts, funds and tiers. */
export function SettingsAdmin() {
  const trust = useLiveQuery<TrustSettings | null>((r) => r.trust.get(), [], ["settings"], null);
  const funds = useLiveQuery<Fund[] | null>((r) => r.funds.listAll(), [], ["settings"], null);
  const tiers = useLiveQuery<Tier[] | null>((r) => r.tiers.list(), [], ["settings"], null);
  const rates = useLiveQuery<BookingRates | null>((r) => r.bookings.getRates(), [], ["settings"], null);
  if (!trust || !funds || !tiers) return <p className="text-ink-soft">Loading…</p>;
  return (
    <div className="space-y-8">
      <h1 className="text-[2rem]">Settings</h1>
      <TrustForm trust={trust} />
      {rates && <RatesForm rates={rates} />}
      <FundsEditor funds={funds} />
      <TiersEditor tiers={tiers} />
    </div>
  );
}

function Saved({ state }: { state: "idle" | "saving" | "saved" | string }) {
  if (state === "idle") return null;
  if (state === "saving") return <span className="text-ink-soft">Saving…</span>;
  if (state === "saved") return <span role="status" className="font-semibold text-success">Saved. The public site updates within a few seconds.</span>;
  return <span role="alert" className="text-error">{state}</span>;
}

function TrustForm({ trust }: { trust: TrustSettings }) {
  const [v, setV] = useState<TrustSettings>(trust);
  const [state, setState] = useState("idle");
  const text = (k: keyof TrustSettings) => ({
    value: String(v[k] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value })),
  });
  const check = (k: keyof TrustSettings) => ({
    checked: !!v[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.checked })),
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[A-Z0-9]+$/.test(v.receiptPrefix)) return setState("Receipt prefix: capital letters and digits only.");
    if ((v.upiId ?? "").trim() && !UPI_ID_RE.test((v.upiId ?? "").trim())) return setState("UPI ID must look like name@bank, e.g. jatbhawan@sbi.");
    if ((v.mapUrl ?? "").trim() && !/^https:\/\/\S+$/.test((v.mapUrl ?? "").trim())) return setState("The map link must start with https://");
    setState("saving");
    try {
      await getRepos().trust.update(v);
      setState("saved");
    } catch (err) {
      setState(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <section className="card grid gap-4 p-4 sm:grid-cols-2">
        <h2 className="font-sans text-xl font-semibold sm:col-span-2">Trust details</h2>
        <Field label="Trust name (Hindi)">{(p) => <input {...p} {...text("nameHi")} lang="hi" className="field" />}</Field>
        <Field label="Trust name (English)">{(p) => <input {...p} {...text("nameEn")} className="field" />}</Field>
        <Field label="Address (Hindi)">{(p) => <textarea {...p} {...text("addressHi")} lang="hi" rows={2} className="field" />}</Field>
        <Field label="Address (English)">{(p) => <textarea {...p} {...text("addressEn")} rows={2} className="field" />}</Field>
        <Field label="Registration no.">{(p) => <input {...p} {...text("regNo")} className="field" />}</Field>
        <Field label="Office email">{(p) => <input {...p} {...text("email")} type="email" className="field" />}</Field>
        <Field label="Office phone">{(p) => <input {...p} {...text("phone")} type="tel" className="field" />}</Field>
        <Field label="Office WhatsApp (10 digits)" hint="Used by the WhatsApp buttons on the site.">{(p) => <input {...p} {...text("whatsapp")} type="tel" className="field" />}</Field>
        <div className="sm:col-span-2">
          <Field label="Google Maps link" hint="In Google Maps, open the Bhawan, press Share, copy the link. Empty: the site opens a map search.">{(p) => <input {...p} {...text("mapUrl")} type="url" placeholder="https://maps.app.goo.gl/…" className="field" />}</Field>
        </div>
        <p className="text-ink-soft sm:col-span-2">The people to call (contact page, home page, footer) are chosen in <Link href="/admin/committee">Committee</Link>. An office phone here replaces them only where there is room for one number.</p>
      </section>

      <section className="card space-y-4 p-4">
        <h2 className="font-sans text-xl font-semibold">Donations and payments</h2>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-1 size-5 accent-maroon" {...check("upiManual")} />
          <span>
            <strong>Manual UPI</strong> instead of online payment: the donate page shows the trust&apos;s UPI QR, the donor enters the UTR, and the
            donation stays pending until you verify it in Donations. Use this until the Razorpay account is ready.
          </span>
        </label>
        <div className="max-w-md">
          <Field label="Trust UPI id" hint="For the QR on the donate page and on booking payment pages, e.g. jatbhawan@sbi">{(p) => <input {...p} {...text("upiId")} className="field" />}</Field>
        </div>
        {upiMissing(v) && <p role="alert" className="font-semibold text-error">UPI ID missing: with Manual UPI on, donations are off until you add it.</p>}
      </section>

      <section className="card grid gap-4 p-4 sm:grid-cols-2">
        <h2 className="font-sans text-xl font-semibold sm:col-span-2">Receipts</h2>
        <Field label="Receipt prefix" hint="Receipt numbers look like JBN/2026-27/0001. Change only at the start of a financial year.">
          {(p) => <input {...p} {...text("receiptPrefix")} className="field uppercase" />}
        </Field>
        <Field label="Signatory (name and designation)" hint="Printed under the signature line.">{(p) => <input {...p} {...text("signatory")} className="field" />}</Field>
        <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
          <input type="checkbox" className="mt-1 size-5 accent-maroon" {...check("has80g")} />
          <span><strong>The trust has a valid 80G certificate.</strong> Shows the 80G line on receipts and asks donors for their PAN.</span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
          <input type="checkbox" className="mt-1 size-5 accent-maroon" {...check("receiptsLive")} />
          <span><strong>Receipts are live.</strong> Removes the &ldquo;SAMPLE: NOT VALID&rdquo; watermark. Turn on at launch, with real trust details above.</span>
        </label>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-primary">Save settings</button>
        <Saved state={state} />
      </div>
    </form>
  );
}

function FundsEditor({ funds }: { funds: Fund[] }) {
  const [draft, setDraft] = useState({ nameHi: "", nameEn: "" });
  const [state, setState] = useState("idle");
  const repos = () => getRepos();
  const save = async (f: Fund, patch: Partial<Fund>) => {
    setState("saving");
    try {
      const { id, ...rest } = { ...f, ...patch };
      await repos().funds.update(id, rest);
      setState("saved");
    } catch (err) {
      setState(String(err));
    }
  };
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-sans text-xl font-semibold">Funds</h2>
      <p className="text-ink-soft">Donors choose a fund on the donate page. A fund that has donations is never deleted; switch it off instead.</p>
      <ul className="space-y-2">
        {funds.map((f) => (
          <li key={f.id} className="grid items-end gap-2 border-b border-line/60 pb-2 sm:grid-cols-[1fr_1fr_6rem_auto]">
            <Field label="Hindi">{(p) => <input {...p} lang="hi" className="field" defaultValue={f.nameHi} onBlur={(e) => e.target.value !== f.nameHi && save(f, { nameHi: e.target.value })} />}</Field>
            <Field label="English">{(p) => <input {...p} className="field" defaultValue={f.nameEn} onBlur={(e) => e.target.value !== f.nameEn && save(f, { nameEn: e.target.value })} />}</Field>
            <Field label="Order">{(p) => <input {...p} type="number" className="field" defaultValue={f.sortOrder} onBlur={(e) => Number(e.target.value) !== f.sortOrder && save(f, { sortOrder: Number(e.target.value) })} />}</Field>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-maroon" checked={f.active !== false} onChange={(e) => save(f, { active: e.target.checked })} /> Offered</label>
          </li>
        ))}
      </ul>
      <form
        className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          if (draft.nameHi.trim().length < 2 || draft.nameEn.trim().length < 2) return setState("Enter the fund name in both languages.");
          const slug = draft.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `fund-${Date.now()}`;
          setState("saving");
          try {
            await repos().funds.create({ slug, nameHi: draft.nameHi.trim(), nameEn: draft.nameEn.trim(), sortOrder: funds.length + 1, active: true });
            setDraft({ nameHi: "", nameEn: "" });
            setState("saved");
          } catch (err) {
            setState(String(err));
          }
        }}
      >
        <Field label="New fund (Hindi)">{(p) => <input {...p} lang="hi" className="field" value={draft.nameHi} onChange={(e) => setDraft((d) => ({ ...d, nameHi: e.target.value }))} />}</Field>
        <Field label="New fund (English)">{(p) => <input {...p} className="field" value={draft.nameEn} onChange={(e) => setDraft((d) => ({ ...d, nameEn: e.target.value }))} />}</Field>
        <button type="submit" className="btn btn-quiet">Add fund</button>
      </form>
      <Saved state={state} />
    </section>
  );
}

function TiersEditor({ tiers }: { tiers: Tier[] }) {
  const [state, setState] = useState("idle");
  const [draft, setDraft] = useState({ nameHi: "", nameEn: "", rupees: "" });
  const [removing, setRemoving] = useState<string | null>(null);
  const lowest = tiers.filter((t) => t.minAmountPaise === 0).length;
  const save = async (t: Tier, patch: Partial<Tier>) => {
    setState("saving");
    try {
      const { id, ...rest } = { ...t, ...patch };
      await getRepos().tiers.update(id, rest);
      setState("saved");
    } catch (err) {
      setState(String(err));
    }
  };
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-sans text-xl font-semibold">Donor tiers</h2>
      <p className="text-ink-soft">A donation goes in the highest tier whose minimum it reaches. Keep one tier at ₹0.</p>
      <ul className="space-y-2">
        {[...tiers].sort((a, b) => b.minAmountPaise - a.minAmountPaise).map((t) => (
          <li key={t.id} className="grid items-end gap-2 border-b border-line/60 pb-2 sm:grid-cols-[1fr_1fr_10rem_auto]">
            <Field label="Hindi">{(p) => <input {...p} lang="hi" className="field" defaultValue={t.nameHi} onBlur={(e) => e.target.value !== t.nameHi && save(t, { nameHi: e.target.value })} />}</Field>
            <Field label="English">{(p) => <input {...p} className="field" defaultValue={t.nameEn} onBlur={(e) => e.target.value !== t.nameEn && save(t, { nameEn: e.target.value })} />}</Field>
            <Field label={`Minimum (now ${formatINR(t.minAmountPaise)})`}>
              {(p) => (
                <input
                  {...p}
                  type="number"
                  min={0}
                  className="field"
                  defaultValue={t.minAmountPaise / 100}
                  onBlur={(e) => {
                    const paise = Math.round(Number(e.target.value) * 100);
                    if (Number.isFinite(paise) && paise >= 0 && paise !== t.minAmountPaise) save(t, { minAmountPaise: paise });
                  }}
                />
              )}
            </Field>
            {/* Every donation needs a tier to fall into: the last one at ₹0 stays. */}
            {t.minAmountPaise === 0 && lowest === 1 ? (
              <span className="flex min-h-11 items-center text-ink-soft">Always kept</span>
            ) : (
              <div className="flex flex-wrap gap-2">
                <DeleteButton
                  confirm={removing === t.id}
                  setConfirm={(on) => setRemoving(on ? t.id : null)}
                  onDelete={async () => {
                    await getRepos().tiers.remove(t.id);
                    setRemoving(null);
                    setState("saved");
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <form
        className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_10rem_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          const paise = Math.round(Number(draft.rupees) * 100);
          if (draft.nameHi.trim().length < 2 || draft.nameEn.trim().length < 2) return setState("Enter the tier name in both languages.");
          if (!draft.rupees.trim() || !Number.isFinite(paise) || paise <= 0) return setState("Enter the smallest amount for the tier.");
          if (tiers.some((t) => t.minAmountPaise === paise)) return setState("Another tier already starts at this amount.");
          setState("saving");
          try {
            await getRepos().tiers.create({ nameHi: draft.nameHi.trim(), nameEn: draft.nameEn.trim(), minAmountPaise: paise, sortOrder: Math.max(0, ...tiers.map((t) => t.sortOrder)) + 1 });
            setDraft({ nameHi: "", nameEn: "", rupees: "" });
            setState("saved");
          } catch (err) {
            setState(String(err));
          }
        }}
      >
        <Field label="New tier (Hindi)">{(p) => <input {...p} lang="hi" className="field" value={draft.nameHi} onChange={(e) => setDraft((d) => ({ ...d, nameHi: e.target.value }))} />}</Field>
        <Field label="New tier (English)">{(p) => <input {...p} className="field" value={draft.nameEn} onChange={(e) => setDraft((d) => ({ ...d, nameEn: e.target.value }))} />}</Field>
        <Field label="Minimum (₹)">{(p) => <input {...p} type="number" min={1} className="field" value={draft.rupees} onChange={(e) => setDraft((d) => ({ ...d, rupees: e.target.value }))} />}</Field>
        <button type="submit" className="btn btn-quiet">Add tier</button>
      </form>
      <Saved state={state} />
    </section>
  );
}
