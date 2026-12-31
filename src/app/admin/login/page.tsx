import { SiteLogo } from "@/components/site/SiteLogo";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { adminGoogleEmails } from "@/lib/admin-account";
import { getAdminSession } from "@/lib/admin-auth";
import { googleReady } from "@/lib/google-ready";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  "1": "Wrong password. Try again.",
  locked: "Too many wrong passwords. Sign-in is paused for 15 minutes.",
  config: "Password sign-in is not set up on this server (ADMIN_ACCOUNT_EMAIL is missing).",
  not_allowed: "That Google account can't open the admin panel. Choose the trust's Gmail account.",
  cancelled: "Sign-in was cancelled.",
  google: "Google sign-in didn't work. Try again, or use the password.",
};

/** Google's four-colour "G", as its sign-in button guidelines ask. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function PasswordForm() {
  return (
    <form method="post" action="/api/admin/login" className="space-y-4">
      {/* Lets password managers file the saved password under a name. */}
      <input type="text" name="username" value="admin" autoComplete="username" readOnly hidden />
      <div>
        <label htmlFor="password" className="field-label">Password</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="field" />
      </div>
      <button type="submit" className="btn btn-outline w-full">Sign in</button>
    </form>
  );
}

/**
 * One big Google button; the password is the spare key, folded away under it.
 * While Google is not switched on in Supabase, only the password is shown.
 */
export default async function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  const { error } = await searchParams;
  const missing = !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !process.env.SUPABASE_SECRET_KEY;
  if (!missing) {
    // Still signed in on this device: straight in, nothing to press.
    const session = await getAdminSession();
    if (session.state === "ok") redirect("/admin");
    if (session.state === "needs_mfa") redirect("/admin/mfa");
  }
  const code = typeof error === "string" ? error : "";
  const message = Object.hasOwn(ERRORS, code) ? ERRORS[code] : undefined;
  const google = missing ? null : await googleReady();
  const emails = adminGoogleEmails();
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
      <div className="card mt-6 space-y-5 p-6">
        {google === false ? (
          <>
            <PasswordForm />
            <p className="small-print" data-testid="google-off">
              One-tap sign-in with Google is not switched on yet. The steps are in docs/GOOGLE-LOGIN.md.
            </p>
          </>
        ) : (
          <>
            <form method="post" action="/api/admin/google" className="space-y-3">
              {code === "not_allowed" && <input type="hidden" name="pick" value="1" />}
              <button type="submit" className="btn btn-quiet min-h-16 w-full gap-3 border-2 text-lg font-semibold">
                <GoogleMark />
                Sign in with Google
              </button>
              <p className="small-print">
                No password needed. Use {emails.length > 1 ? "one of these Gmail accounts" : "the trust's Gmail"}:
                {emails.map((e) => <span key={e} className="block font-semibold break-words">{e}</span>)}
              </p>
            </form>
            {/* Open when Google may not be available, or a password was just refused. */}
            <details open={google === null || ["1", "locked", "config", "google"].includes(code)} className="border-t border-line pt-3">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-maroon">Use the password instead</summary>
              <div className="pt-3"><PasswordForm /></div>
            </details>
          </>
        )}
      </div>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center self-start text-sm font-semibold">
        ← Back to the website
      </Link>
    </main>
  );
}
