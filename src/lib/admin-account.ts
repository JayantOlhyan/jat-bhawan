/**
 * Two ways into the admin panel, both Supabase Auth users with
 * app_metadata.role = "admin":
 *
 * 1. Google: only the trust's office address. ADMIN_GOOGLE_EMAIL replaces it
 *    (several addresses: separate them with commas).
 *    Not read from Admin → Settings: whoever is signed in must never be able to
 *    hand the panel to another account by editing the email shown on the website.
 * 2. Password: one user with a fixed address (never shown, never emailed); set or
 *    reset its password with `npm run admin:create -- '<password>'`. The address
 *    is the account's user name, so it is not kept in this (public) repository:
 *    production sets ADMIN_ACCOUNT_EMAIL. Development and tests fall back to a
 *    local address.
 */
const DEFAULT_ADMIN_EMAIL = "jaatsabhanajafgarh@gmail.com";

/** Every Google address that may open the panel; never empty. */
export function adminGoogleEmails(): string[] {
  const set = (process.env.ADMIN_GOOGLE_EMAIL ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return set.length ? set : [DEFAULT_ADMIN_EMAIL];
}

/** The password account's address, or null when production has none set. */
function passwordAccountEmailOrNull(): string | null {
  const v = process.env.ADMIN_ACCOUNT_EMAIL?.trim();
  if (v) return v.toLowerCase();
  return process.env.NODE_ENV === "production" ? null : "admin@localhost.test";
}

/** The password account's address; throws in production when it is not set. */
export function adminAccountEmail(): string {
  const v = passwordAccountEmailOrNull();
  if (v) return v;
  throw new Error("ADMIN_ACCOUNT_EMAIL is not set. Set it in the hosting environment variables (Netlify → Site configuration → Environment variables).");
}

interface AdminClaims {
  email?: string;
  app_metadata?: { role?: string };
}

/**
 * True for a session of one of the two admin accounts: the server has marked it
 * app_metadata.role = "admin" (only the secret key can set app_metadata; for the
 * Google account /api/admin/callback does so only after Google vouched for the
 * address), and its address is one of the allowed ones.
 */
export function isAdminClaims(claims: AdminClaims | null | undefined): boolean {
  if (claims?.app_metadata?.role !== "admin") return false;
  const email = claims.email?.toLowerCase();
  return !!email && (adminGoogleEmails().includes(email) || email === passwordAccountEmailOrNull());
}

/** True when the address is a Google admin account (it has no password to protect). */
export function isGoogleAdmin(email: string): boolean {
  return adminGoogleEmails().includes(email.toLowerCase());
}
