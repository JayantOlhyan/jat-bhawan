"use client";

import { useState } from "react";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { MembershipApplication, MembershipPlan, MemberType } from "@/lib/data/types";
import { formatINR } from "@/lib/money";
import { MemberMessages } from "./MessagesLog";

const TYPES: Record<MemberType, string> = { general: "General", life: "Life", founder: "Founder", honorary: "Honorary" };
const STATUS_STYLE: Record<MembershipApplication["status"], string> = {
  pending_approval: "bg-warn-tint text-warn border-warn",
  approved: "bg-success-tint text-success border-success",
  rejected: "bg-error-tint text-error border-error",
};
const PAY: Record<string, string> = { upi_manual: "UPI (check UTR in bank)", cash: "To pay at office", online: "Online", none: "No fee" };

type Flash = { kind: "ok" | "bad"; text: string } | null;

export function MembershipAdmin() {
  const [filter, setFilter] = useState<MembershipApplication["status"] | "">("pending_approval");
  const apps = useLiveQuery<MembershipApplication[] | null>((r) => r.membership.applications(filter || undefined), [filter], ["membership"], null);
  const plans = useLiveQuery<MembershipPlan[] | null>((r) => r.membership.plans(), [], ["membership"], null);
  const [flash, setFlash] = useState<Flash>(null);

  return (
    <div className="space-y-8">
      <h1 className="text-[2rem]">Membership</h1>
      {flash && (
        <p role="status" className={`rounded border p-3 font-medium ${flash.kind === "ok" ? "border-success bg-success-tint text-success" : "border-error bg-error-tint text-error"}`}>{flash.text}</p>
      )}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <h2 className="mr-auto text-[1.5rem]">Applications</h2>
          <label className="text-[0.95rem]">
            Show{" "}
            <select className="field inline-block w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="pending_approval">Waiting for approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="">All</option>
            </select>
          </label>
        </div>
        {!apps || !plans ? <p className="text-ink-soft">Loading…</p> : apps.length === 0 ? (
          <p className="text-ink-soft">No applications here.</p>
        ) : (
          <ul className="space-y-3">
            {apps.map((a) => <Application key={a.id} app={a} plan={plans.find((p) => p.id === a.planId)} setFlash={setFlash} />)}
          </ul>
        )}
      </section>
      <Plans plans={plans} setFlash={setFlash} />
    </div>
  );
}

function Application({ app: a, plan, setFlash }: { app: MembershipApplication; plan?: MembershipPlan; setFlash: (f: Flash) => void }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);

  const showPhoto = async () => {
    if (a.photoPath) setPhoto(await getRepos().membership.photoUrl(a.photoPath));
  };
  const approve = async () => {
    if (a.paymentSource === "upi_manual" && !confirm(`Approve ${a.name}? Check first that ${formatINR(a.feePaise)} with UTR ${a.paymentRef} is in the bank statement.`)) return;
    if (a.paymentSource === "cash" && !confirm(`Approve ${a.name}? Only if the fee of ${formatINR(a.feePaise)} has been received at the office.`)) return;
    setBusy(true);
    try {
      const m = await getRepos().membership.approve(a.id, "");
      setFlash({ kind: "ok", text: `${m.name} is now member ${m.memberNo}. Their number and card are being sent to ${a.mobile}. Card: /hi/card/${m.cardCode}` });
    } catch (e) {
      setFlash({ kind: "bad", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  const reject = async () => {
    if (reason.trim().length < 5) return setFlash({ kind: "bad", text: "Give a reason (at least 5 characters)." });
    setBusy(true);
    try {
      await getRepos().membership.reject(a.id, "", reason.trim());
      setFlash({ kind: "ok", text: `Application from ${a.name} rejected. If a fee was paid, refund it to ${a.mobile}.` });
      setRejecting(false);
    } catch (e) {
      setFlash({ kind: "bad", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="card space-y-2 p-4" data-testid="application">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{a.name}{a.nameHi ? <span lang="hi" className="font-normal text-ink-soft"> · {a.nameHi}</span> : null}</p>
          <p className="text-ink-soft">S/o {a.fatherName} · {a.village}{a.gotra ? ` · ${a.gotra}` : ""}</p>
          <p className="text-ink-soft">{a.mobile}{a.email ? ` · ${a.email}` : ""}{a.dob ? ` · born ${a.dob}` : ""}</p>
          {a.address && <p className="text-ink-soft">{a.address}</p>}
          {a.proposerName && <p className="text-ink-soft">Proposed by {a.proposerName}</p>}
        </div>
        <span className={`rounded border px-2 text-[0.85rem] font-semibold ${STATUS_STYLE[a.status]}`}>{a.status.replace("_", " ")}</span>
      </div>
      <p>
        <b>{plan ? plan.nameEn : a.planId}</b> · {a.feePaise ? formatINR(a.feePaise) : "No fee"} · {PAY[a.paymentSource ?? "none"]}
        {a.paymentRef && <span className="tabular-nums"> · UTR <b>{a.paymentRef}</b></span>}
      </p>
      <p className="text-[0.9rem] text-ink-soft">
        Applied {new Date(a.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · {a.consentDisplay ? "Agrees to be listed publicly" : "Not to be listed publicly"}
        {a.decidedBy && ` · decided by ${a.decidedBy}`}{a.rejectReason && ` · reason: ${a.rejectReason}`}
      </p>
      {a.photoPath && (photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
        <img src={photo} alt={`Photo of ${a.name}`} className="h-40 w-32 rounded border border-line object-cover" />
      ) : (
        <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={showPhoto}>Show photo</button>
      ))}
      {a.status === "approved" && a.memberId && (
        <details className="pt-1">
          <summary className="cursor-pointer font-medium">Member number and card message</summary>
          <div className="pt-2"><MemberMessages memberId={a.memberId} /></div>
        </details>
      )}
      {a.status === "approved" && !a.memberId && <p className="text-ink-soft">This member was deleted later. The application stays as the record of the fee.</p>}
      {a.status === "pending_approval" && (
        <div className="flex flex-wrap items-end gap-2 pt-1">
          <button type="button" className="btn btn-primary min-h-10" disabled={busy} onClick={approve}>Approve</button>
          {rejecting ? (
            <>
              <input className="field w-auto flex-1" placeholder="Reason (shown in the log)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason for rejecting" />
              <button type="button" className="btn btn-outline min-h-10 text-error" disabled={busy} onClick={reject}>Reject</button>
              <button type="button" className="btn btn-quiet min-h-10" onClick={() => setRejecting(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className="btn btn-quiet min-h-10 text-error" onClick={() => setRejecting(true)}>Reject…</button>
          )}
        </div>
      )}
    </li>
  );
}

const emptyPlan: Omit<MembershipPlan, "id"> = { memberType: "general", nameHi: "", nameEn: "", feePaise: 0, validityMonths: 12, active: false, sortOrder: 9 };

function Plans({ plans, setFlash }: { plans: MembershipPlan[] | null; setFlash: (f: Flash) => void }) {
  const [editing, setEditing] = useState<(Omit<MembershipPlan, "id"> & { id: string | null }) | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const { id, ...input } = editing;
    if (!input.nameHi.trim() || !input.nameEn.trim()) return setFlash({ kind: "bad", text: "Give the plan a Hindi and an English name." });
    try {
      await getRepos().membership.savePlan(id, { ...input, nameHi: input.nameHi.trim(), nameEn: input.nameEn.trim() });
      setFlash({ kind: "ok", text: `Plan saved${input.active ? " and shown on the membership page" : " (hidden from the public until switched on)"}.` });
      setEditing(null);
    } catch (err) {
      setFlash({ kind: "bad", text: err instanceof Error ? err.message : String(err) });
    }
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-[1.5rem]">Plans and fees</h2>
        <button type="button" className="btn btn-outline min-h-10" onClick={() => setEditing({ ...emptyPlan, id: null })}>Add plan</button>
      </div>
      <p className="text-ink-soft">Only plans switched on appear on the public membership page. Fees here are what applicants pay.</p>
      {!plans ? <p className="text-ink-soft">Loading…</p> : (
        <ul className="divide-y divide-line">
          {plans.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="mr-auto">
                <b>{p.nameEn}</b> <span lang="hi" className="text-ink-soft">{p.nameHi}</span>
                <span className="block text-[0.9rem] text-ink-soft">{TYPES[p.memberType]} · {p.feePaise ? formatINR(p.feePaise) : "No fee"} · {p.validityMonths ? `${p.validityMonths} months` : "Lifetime"}</span>
              </span>
              <span className={`rounded border px-2 text-[0.85rem] font-semibold ${p.active ? "border-success text-success" : "border-line text-ink-soft"}`}>{p.active ? "On" : "Off"}</span>
              <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={() => setEditing({ ...p })}>Edit</button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <form onSubmit={save} className="grid gap-3 rounded border border-line p-4 sm:grid-cols-2" aria-label="Edit plan">
          <div><label className="field-label" htmlFor="pl-en">Name (English)</label><input id="pl-en" className="field" value={editing.nameEn} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} /></div>
          <div><label className="field-label" htmlFor="pl-hi">Name (Hindi)</label><input id="pl-hi" lang="hi" className="field" value={editing.nameHi} onChange={(e) => setEditing({ ...editing, nameHi: e.target.value })} /></div>
          <div><label className="field-label" htmlFor="pl-type">Member type</label>
            <select id="pl-type" className="field" value={editing.memberType} onChange={(e) => setEditing({ ...editing, memberType: e.target.value as MemberType })}>
              {Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></div>
          <div><label className="field-label" htmlFor="pl-fee">Fee (₹)</label><input id="pl-fee" type="number" min={0} step={1} className="field" value={editing.feePaise / 100} onChange={(e) => setEditing({ ...editing, feePaise: Math.max(0, Math.round(Number(e.target.value) || 0)) * 100 })} /></div>
          <div><label className="field-label" htmlFor="pl-val">Valid for (months, empty = lifetime)</label><input id="pl-val" type="number" min={1} className="field" value={editing.validityMonths ?? ""} onChange={(e) => setEditing({ ...editing, validityMonths: e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : undefined })} /></div>
          <div><label className="field-label" htmlFor="pl-ord">Order</label><input id="pl-ord" type="number" className="field" value={editing.sortOrder} onChange={(e) => setEditing({ ...editing, sortOrder: Math.round(Number(e.target.value) || 0) })} /></div>
          <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} /> Show this plan on the public membership page</label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="btn btn-primary">Save plan</button>
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
