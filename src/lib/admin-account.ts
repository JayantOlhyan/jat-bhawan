import "server-only";

/**
 * The admin signs in with a password only. Behind the scenes it is one Supabase
 * Auth user with this address (never shown, never emailed); set or reset its
 * password with `npm run admin:create -- '<password>'`.
 *
 * The address is the account's user name, so it is not kept in this (public)
 * repository: production must set ADMIN_ACCOUNT_EMAIL. Only development and
 * tests fall back to a local address.
 */
export function adminAccountEmail(): string {
  const v = process.env.ADMIN_ACCOUNT_EMAIL?.trim();
  if (v) return v;
  if (process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_ACCOUNT_EMAIL is not set. Set it in the hosting environment variables (Netlify → Site configuration → Environment variables).");
  }
  return "admin@localhost.test";
}
