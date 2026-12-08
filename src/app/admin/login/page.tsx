import { SiteLogo } from "@/components/site/SiteLogo";
import type { Metadata } from "next";
import Link from "next/link";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  "1": "Wrong password. Try again.",
  locked: "Too many wrong passwords. Sign-in is paused for 15 minutes.",
  config: "Admin sign-in is not set up on this server (ADMIN_ACCOUNT_EMAIL is missing).",
};

export default async function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  const { error } = await searchParams;
  const missing = !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !process.env.SUPABASE_SECRET_KEY;
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <main className="container-site flex max-w-md flex-col py-16">
      <SiteLogo size={64} className="mb-3" />
      <h1 className="text-[2rem]">Admin</h1>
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
        {/* Lets password managers file the saved password under a name. */}
        <input type="text" name="username" value="admin" autoComplete="username" readOnly hidden />
        <div>
          <label htmlFor="password" className="field-label">Password</label>
          <input id="password" name="password" type="password" required autoFocus autoComplete="current-password" className="field" />
        </div>
        <button type="submit" className="btn btn-primary w-full">Sign in</button>
      </form>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center self-start text-sm font-semibold">
        ← Back to the website
      </Link>
    </main>
  );
}
