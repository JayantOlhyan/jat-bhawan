import type { Metadata } from "next";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  "1": "Wrong email or password. Try again.",
  role: "This account is not an admin. Ask an existing admin to add you (Admin → Admins).",
};

export default async function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  const { error } = await searchParams;
  const missing = !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !process.env.SUPABASE_SECRET_KEY;
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <main className="container-site flex max-w-md flex-col py-16">
      <h1 className="text-[2rem]">Admin sign in</h1>
      <hr className="rule-mark mt-2" />
      {missing && (
        <p role="alert" className="mt-6 rounded-md border border-error bg-error-tint p-3 text-error">
          Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY (see .env.example).
        </p>
      )}
      {message && (
        <p role="alert" className="mt-6 rounded-md border border-error bg-error-tint p-3 text-error">{message}</p>
      )}
      <form method="post" action="/api/admin/login" className="card mt-6 space-y-4 p-6">
        <div>
          <label htmlFor="email" className="field-label">Email</label>
          <input id="email" name="email" type="email" required autoComplete="username" className="field" />
        </div>
        <div>
          <label htmlFor="password" className="field-label">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" className="field" />
        </div>
        <button type="submit" className="btn btn-primary w-full">Sign in</button>
      </form>
    </main>
  );
}
