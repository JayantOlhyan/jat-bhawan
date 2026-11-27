"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { AdminUser, ApplicationStatus, MemberType, MembershipApplication, MembershipPlan } from "@/lib/data/types";
import { formatDate } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { rupees, toPaise, useAction } from "./useAction";

const STATUS: { value: ApplicationStatus; label: string }[] = [
  { value: "pending_approval", label: "Waiting for approval" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

export function MembershipAdmin() {
  const [tab, setTab] = useState<"apps" | "plans">("apps");
  return (
    <div className="space-y-6">
      <h1 className="text-[2rem]">Membership</h1>
      <div role="tablist" className="flex gap-2">
        {(["apps", "plans"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" className={`btn ${tab === k ? "btn-primary" : "btn-quiet"}`} onClick={() => setTab(k)}>
            {k === "apps" ? "Applications" : "Plans & fees"}
          </button>
        ))}
      </div>
      {tab === "apps" ? <Applications /> : <Plans />}
    </div>
  );
}

function Applications() {
  const [status, setStatus] = useState<ApplicationStatus>("pending_approval");
  const apps = useLiveQuery<MembershipApplication[] | null>((r) => r.membership.applications(status), [status], ["membership"], null);
  const plans = useLiveQuery<MembershipPlan[]>((r) => r.membership.plans(), [], ["membership"], []);
  const me = useLiveQuery<AdminUser | null>((r) => r.admin.me(), [], [], null);
  const [rejecting, setRejecting] = useState<MembershipApplication | null>(null);
  const [reason, setReason] = useState("");
  const { busy, run, banner } = useAction();
  const canDecide = !me || me.role !== "viewer";
  const planName = (id: string) => plans.find((p) => p.id === id)?.nameEn ?? "—";

  return (
    <div className="space-y-4">
      {banner}
      <div className="max-w-xs">
        <label htmlFor="ast" className="field-label">Show</label>
        <select id="ast" className="field" value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)}>
          {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      {!apps ? <p className="text-ink-soft">Loading…</p> : apps.length === 0 ? <p className="text-ink-soft">Nothing here.</p> : (
        <ul className="space-y-3" data-testid="applications">
          {apps.map((a) => (
            <li key={a.id} className="card flex flex-wrap gap-4 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed private URL */}
              {a.photo ? <img src={a.photo} alt={`Photo of ${a.name}`} className="h-28 w-24 rounded-md object-cover" /> : <div className="flex h-28 w-24 items-center justify-center rounded-md bg-sand text-ink-soft">No photo</div>}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[0.85rem] text-ink-soft">#{a.id.slice(0, 8).toUpperCase()} · {formatDate("en", a.createdAt)} · {planName(a.planId)}</p>
                <p className="text-lg font-semibold">{a.name} {a.nameHi && <span lang="hi" className="font-normal text-ink-soft">{a.nameHi}</span>}</p>
                <p>S/o / W/o {a.fatherName}{a.gotra ? ` · ${a.gotra}` : ""} · {a.village}</p>
                <p><a href={`tel:${a.phone}`}>{a.phone}</a>{a.email ? ` · ${a.email}` : ""}{a.dob ? ` · born ${a.dob}` : ""}</p>
                {a.address && <p className="text-ink-soft">{a.address}</p>}
                {a.proposerName && <p className="text-ink-soft">Proposed by {a.proposerName}</p>}
                <p className="text-ink-soft">{a.consentDisplay ? "Agreed to be listed publicly" : "Not to be listed publicly"}</p>
                {a.status === "rejected" && <p className="text-error">Rejected by {a.decidedBy}: {a.rejectReason}</p>}
                {a.status === "approved" && <p className="text-success">Approved by {a.decidedBy}</p>}
              </div>
              {a.status === "pending_approval" && canDecide && (
                <div className="flex flex-col gap-2">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(async () => { const m = await getRepos().membership.approve(a.id); return m; }, `${a.name} approved and added to members.`)}>Approve</button>
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => { setRejecting(a); setReason(""); }}>Reject…</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal open={rejecting !== null} title="Reject application" onClose={() => setRejecting(null)}>
        {rejecting && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => getRepos().membership.reject(rejecting.id, reason), "Application rejected.")) setRejecting(null); }}>
            <p>Rejecting <strong>{rejecting.name}</strong>. The reason is kept in the record. If a fee was paid, refund it.</p>
            <label htmlFor="rr" className="field-label">Reason *</label>
            <textarea id="rr" className="field" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={busy || reason.trim().length < 3}>Reject</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

function Plans() {
  const plans = useLiveQuery<MembershipPlan[] | null>((r) => r.membership.plans(), [], ["membership"], null);
  const [editing, setEditing] = useState<MembershipPlan | "new" | null>(null);
  if (!plans) return <p className="text-ink-soft">Loading…</p>;
  return (
    <div className="space-y-4">
      <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>Add plan</button>
      <table className="w-full text-left">
        <thead className="border-b border-line"><tr>{["Plan", "Type", "Fee", "Validity", "Shown", ""].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id} className="border-b border-line/60">
              <td className="px-2 py-1">{p.nameEn} <span lang="hi" className="text-ink-soft">{p.nameHi}</span></td>
              <td className="px-2 py-1">{p.memberType}</td>
              <td className="px-2 py-1 tabular-nums">{formatINR(p.feePaise)}</td>
              <td className="px-2 py-1">{p.validityMonths === null ? "Lifetime" : `${p.validityMonths} months`}</td>
              <td className="px-2 py-1">{p.isActive ? "Yes" : "No"}</td>
              <td className="px-2 py-1"><button type="button" className="btn btn-quiet min-h-9 px-2" onClick={() => setEditing(p)}>Edit</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Modal open={editing !== null} title={editing === "new" ? "Add plan" : "Edit plan"} onClose={() => setEditing(null)}>
        {editing !== null && <PlanForm plan={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

function PlanForm({ plan, onDone }: { plan: MembershipPlan | null; onDone: () => void }) {
  const [v, setV] = useState({
    nameEn: plan?.nameEn ?? "", nameHi: plan?.nameHi ?? "", memberType: plan?.memberType ?? ("general" as MemberType), fee: plan ? rupees(plan.feePaise) : "",
    lifetime: plan ? plan.validityMonths === null : false, months: String(plan?.validityMonths ?? 12), isActive: plan?.isActive ?? true, sortOrder: String(plan?.sortOrder ?? 10),
  });
  const { busy, run, banner } = useAction();
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const ok = await run(() => getRepos().membership.savePlan(plan?.id ?? null, {
        nameEn: v.nameEn.trim(), nameHi: v.nameHi.trim(), memberType: v.memberType, feePaise: toPaise(v.fee),
        validityMonths: v.lifetime ? null : Math.max(1, Number(v.months) || 12), isActive: v.isActive, sortOrder: Number(v.sortOrder) || 0,
      }));
      if (ok) onDone();
    }}>
      <div className="sm:col-span-2">{banner}</div>
      <div><label htmlFor="pl-en" className="field-label">Name (English)</label><input id="pl-en" className="field" value={v.nameEn} onChange={(e) => setV({ ...v, nameEn: e.target.value })} /></div>
      <div><label htmlFor="pl-hi" className="field-label">Name (Hindi)</label><input id="pl-hi" lang="hi" className="field" value={v.nameHi} onChange={(e) => setV({ ...v, nameHi: e.target.value })} /></div>
      <div><label htmlFor="pl-type" className="field-label">Member type</label>
        <select id="pl-type" className="field" value={v.memberType} onChange={(e) => setV({ ...v, memberType: e.target.value as MemberType })}>
          {(["life", "general", "founder", "honorary"] as const).map((t) => <option key={t} value={t}>{t}</option>)}
        </select></div>
      <div><label htmlFor="pl-fee" className="field-label">Fee (₹)</label><input id="pl-fee" type="number" min={0} className="field" value={v.fee} onChange={(e) => setV({ ...v, fee: e.target.value })} /></div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={v.lifetime} onChange={(e) => setV({ ...v, lifetime: e.target.checked })} /> Lifetime</label>
      {!v.lifetime && <div><label htmlFor="pl-m" className="field-label">Valid for (months)</label><input id="pl-m" type="number" min={1} className="field" value={v.months} onChange={(e) => setV({ ...v, months: e.target.value })} /></div>}
      <label className="flex items-center gap-2"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Show on the website</label>
      <div><label htmlFor="pl-o" className="field-label">Display order</label><input id="pl-o" type="number" className="field" value={v.sortOrder} onChange={(e) => setV({ ...v, sortOrder: e.target.value })} /></div>
      <div className="flex gap-2 sm:col-span-2"><button type="submit" className="btn btn-primary" disabled={busy || !v.nameEn || !v.nameHi || v.fee === ""}>Save</button><button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button></div>
    </form>
  );
}
