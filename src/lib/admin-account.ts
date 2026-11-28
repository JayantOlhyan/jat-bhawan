import "server-only";

/**
 * The admin signs in with a password only. Behind the scenes it is one Supabase
 * Auth user with this fixed address (never shown, never emailed); set or reset
 * its password with `npm run admin:create -- '<password>'`.
 */
export const ADMIN_ACCOUNT_EMAIL = process.env.ADMIN_ACCOUNT_EMAIL || "admin@jat-samaj-najafgarh.in";
