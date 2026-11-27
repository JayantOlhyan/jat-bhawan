"use client";

import { useCallback, useEffect, useState } from "react";
import { Field } from "@/components/ui/Field";
import { formatDate } from "@/lib/format";

interface AdminRow {
  id: string;
  email: string;
  lastSignIn: string | null;
}

export function AdminsAdmin({ meId }: { meId: string }) {
  const [admins, setAdmins] = useState<AdminRow[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const res = await fetch("/api/admin/admins");
    const json = (await res.json()) as { admins?: AdminRow[]; error?: string };
    if (json.admins) setAdmins(json.admins);
    else setMsg({ ok: false, text: json.error ?? "Could not load admins" });
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
  }, [load]);

  const call = async (method: string, url: string, body?: unknown, ok?: string) => {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setMsg(res.ok ? { ok: true, text: ok ?? "Done." } : { ok: false, text: json.error ?? "Failed" });
    if (res.ok) load();
    return res.ok;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[2rem]">Admins</h1>
      <p className="max-w-3xl text-ink-soft">Everyone listed here can change anything in the admin: donations, bookings, website text, photos and settings. Add only trusted committee members.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-md border p-3 ${msg.ok ? "border-success bg-success-tint text-success" : "border-error bg-error-tint text-error"}`}>{msg.text}</p>}
      <section className="card p-4">
        {!admins ? (
          <p className="text-ink-soft">Loading…</p>
        ) : (
          <ul>
            {admins.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 py-2">
                <span>
                  <strong>{a.email}</strong> {a.id === meId && <span className="text-ink-soft">(you)</span>}
                  <span className="block text-[0.9rem] text-ink-soft">Last sign-in: {a.lastSignIn ? formatDate("en", a.lastSignIn, { month: "short", hour: "numeric", minute: "2-digit" }) : "never"}</span>
                </span>
                {a.id !== meId && (
                  <button type="button" className="btn btn-quiet text-error" onClick={() => call("DELETE", `/api/admin/admins?id=${a.id}`, undefined, `${a.email} is no longer an admin.`)}>
                    Remove admin rights
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <AddAdmin onAdd={(email, password) => call("POST", "/api/admin/admins", { email, password }, `${email} can now sign in at /admin with the password you set.`)} />
      <ChangePassword onChange={(password) => call("POST", "/api/admin/password", { password }, "Your password is changed.")} />
    </div>
  );
}

function AddAdmin({ onAdd }: { onAdd: (email: string, password: string) => Promise<boolean> }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form className="card grid items-end gap-3 p-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async (e) => { e.preventDefault(); if (await onAdd(email, password)) { setEmail(""); setPassword(""); } }}>
      <h2 className="font-sans text-xl font-semibold sm:col-span-3">Add an admin</h2>
      <Field label="Email">{(p) => <input {...p} type="email" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Field label="Starting password (10+ characters)" hint="Tell them in person; they change it here after signing in.">{(p) => <input {...p} type="text" minLength={10} required autoComplete="off" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <button type="submit" className="btn btn-primary">Add admin</button>
    </form>
  );
}

function ChangePassword({ onChange }: { onChange: (password: string) => Promise<boolean> }) {
  const [password, setPassword] = useState("");
  return (
    <form className="card grid items-end gap-3 p-4 sm:grid-cols-[1fr_auto]" onSubmit={async (e) => { e.preventDefault(); if (await onChange(password)) setPassword(""); }}>
      <h2 className="font-sans text-xl font-semibold sm:col-span-2">Change my password</h2>
      <Field label="New password (10+ characters)">{(p) => <input {...p} type="password" minLength={10} required autoComplete="new-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <button type="submit" className="btn btn-primary">Change password</button>
    </form>
  );
}
