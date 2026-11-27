"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

/** Landing page of the reset / invite email link. The admin sets their own password here. */
export function ResetForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 12) return setError("Use at least 12 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");
    const { error: err } = await browserClient().auth.updateUser({ password });
    if (err) return setError(err.message);
    router.replace("/admin/mfa");
  };

  return (
    <form onSubmit={submit} className="card mt-6 space-y-4 p-6">
      {error && <p role="alert" className="rounded-md border border-error bg-error-tint p-3 text-error">{error}</p>}
      <div>
        <label htmlFor="pw" className="field-label">New password (12+ characters)</label>
        <input id="pw" type="password" autoComplete="new-password" required className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div>
        <label htmlFor="pw2" className="field-label">Repeat it</label>
        <input id="pw2" type="password" autoComplete="new-password" required className="field" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary w-full">Save password</button>
    </form>
  );
}
