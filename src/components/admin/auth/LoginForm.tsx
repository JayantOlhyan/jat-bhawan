"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await browserClient().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setMsg({ kind: "bad", text: "Email or password is wrong." });
    router.replace("/admin/mfa");
  };

  const forgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await browserClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/admin/reset` });
    setBusy(false);
    // Same message either way, so the form doesn't reveal which emails are admins.
    setMsg({ kind: "ok", text: "If that email has an admin login, a reset link is on its way." });
  };

  return (
    <form onSubmit={mode === "signin" ? signIn : forgot} className="card mt-6 space-y-4 p-6">
      {msg && <p role={msg.kind === "bad" ? "alert" : "status"} className={`rounded-md border p-3 ${msg.kind === "bad" ? "border-error bg-error-tint text-error" : "border-success bg-success-tint text-success"}`}>{msg.text}</p>}
      <div>
        <label htmlFor="email" className="field-label">Email</label>
        <input id="email" type="email" required autoComplete="username" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {mode === "signin" && (
        <div>
          <label htmlFor="password" className="field-label">Password</label>
          <input id="password" type="password" required autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Send reset link"}</button>
      <button type="button" className="btn btn-quiet w-full" onClick={() => { setMode(mode === "signin" ? "forgot" : "signin"); setMsg(null); }}>
        {mode === "signin" ? "Forgot password?" : "Back to sign in"}
      </button>
    </form>
  );
}
