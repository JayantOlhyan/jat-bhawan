"use client";

import { useState } from "react";
import { Field } from "@/components/ui/Field";

/** Changes the admin password (there is one admin password, shared by whoever runs the office). */
export function PasswordAdmin() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setMsg({ ok: false, text: "The two passwords do not match." });
    const res = await fetch("/api/admin/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setMsg(res.ok ? { ok: true, text: "Password changed. Use the new one next time you sign in." } : { ok: false, text: json.error ?? "Failed" });
    if (res.ok) { setPassword(""); setConfirm(""); }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-[2rem]">Admin password</h1>
      <p className="max-w-3xl text-ink-soft">Anyone with this password can change anything in the admin: donations, bookings, website text, photos and settings. Share it only with trusted committee members, and change it when someone leaves. Sign-in with the trust&apos;s Google account is not affected.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-md border p-3 ${msg.ok ? "border-success bg-success-tint text-success" : "border-error bg-error-tint text-error"}`}>{msg.text}</p>}
      <form className="card grid max-w-2xl items-end gap-3 p-4 sm:grid-cols-2" onSubmit={submit}>
        <h2 className="font-sans text-xl font-semibold sm:col-span-2">Change the password</h2>
        <Field label="New password (10+ characters)">{(p) => <input {...p} type="password" minLength={10} required autoComplete="new-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Field label="Type it again">{(p) => <input {...p} type="password" minLength={10} required autoComplete="new-password" className="field" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}</Field>
        <button type="submit" className="btn btn-primary sm:col-span-2 sm:justify-self-start">Change password</button>
      </form>
    </div>
  );
}
