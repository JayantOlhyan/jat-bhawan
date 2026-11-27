"use client";

import { Fragment, useState } from "react";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { AdminRole, AdminUser, AuditEntry } from "@/lib/data/types";
import { formatDate } from "@/lib/format";
import { useAction } from "./useAction";

const ROLE_HELP: Record<AdminRole, string> = {
  super: "Everything: money, settings, admins",
  approver: "Approves membership applications; sees everything",
  viewer: "Read-only (e.g. treasurer reports)",
};

export function UsersAdmin() {
  const users = useLiveQuery<AdminUser[] | null>((r) => r.admin.users(), [], ["settings"], null);
  const audit = useLiveQuery<AuditEntry[] | null>((r) => r.admin.audit(200), [], ["settings", "donations", "bookings", "members", "membership"], null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("viewer");
  const [open, setOpen] = useState<number | null>(null);
  const { busy, run, banner } = useAction();

  return (
    <div className="space-y-8">
      <h1 className="text-[2rem]">Admins & activity log</h1>
      <section className="card space-y-3 p-5">
        <h2 className="text-[1.5rem]">Admins</h2>
        {banner}
        {!users ? <p className="text-ink-soft">Loading…</p> : (
          <ul className="divide-y divide-line">
            {users.map((u) => (
              <li key={u.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{u.email} · <strong>{u.role}</strong> <span className="text-ink-soft">({ROLE_HELP[u.role]})</span></span>
                <span className="flex gap-2">
                  <select aria-label={`Role for ${u.email}`} className="field min-h-9 w-auto" value={u.role} onChange={(e) => void run(() => getRepos().admin.setUser(u.email, e.target.value as AdminRole), "Role updated.")}>
                    {(["super", "approver", "viewer"] as const).map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <button type="button" className="btn btn-quiet min-h-9 px-2 text-error" onClick={() => { if (window.confirm(`Remove admin access for ${u.email}?`)) void run(() => getRepos().admin.removeUser(u.userId), "Admin removed."); }}>Remove</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form className="grid gap-3 sm:grid-cols-[1fr_auto_auto]" onSubmit={async (e) => { e.preventDefault(); if (await run(() => getRepos().admin.setUser(email, role), `Invitation sent to ${email}. They set their own password from the email, then set up 2-step sign-in.`)) setEmail(""); }}>
          <div><label htmlFor="au-e" className="field-label">Add admin by email</label><input id="au-e" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><label htmlFor="au-r" className="field-label">Role</label>
            <select id="au-r" className="field" value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>{(["viewer", "approver", "super"] as const).map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
          <div className="flex items-end"><button type="submit" className="btn btn-primary" disabled={busy || !email.includes("@")}>Invite</button></div>
        </form>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-[1.5rem]">Activity log</h2>
        <p className="text-ink-soft">Every change to money, bookings, members and settings, newest first. It cannot be edited.</p>
        {!audit ? <p className="text-ink-soft">Loading…</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-[0.9rem]">
              <thead className="border-b border-line"><tr>{["When", "Who", "What", "Record", ""].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
              <tbody>
                {audit.map((a) => (
                  <Fragment key={a.id}>
                    <tr className="border-b border-line/60">
                      <td className="px-2 py-1 whitespace-nowrap">{formatDate("en", a.at, { dateStyle: "medium", timeStyle: "short" })}</td>
                      <td className="px-2 py-1">{a.actor}</td>
                      <td className="px-2 py-1">{a.tableName === "action" ? a.rowId : `${a.action} ${a.tableName}`}</td>
                      <td className="px-2 py-1 font-mono text-[0.8rem]">{a.tableName === "action" ? "" : a.rowId.slice(0, 8)}</td>
                      <td className="px-2 py-1"><button type="button" className="btn btn-quiet min-h-8 px-2" onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? "Hide" : "Details"}</button></td>
                    </tr>
                    {open === a.id && (
                      <tr><td colSpan={5} className="bg-sand/50 px-2 py-2"><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[0.8rem]">{JSON.stringify({ before: a.before, after: a.after }, null, 2)}</pre></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
