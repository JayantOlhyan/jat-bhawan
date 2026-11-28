/**
 * Seed data marks what the office has not supplied yet ("[placeholder]", 98XXXXXX00,
 * office@example.org). Such values are never published as structured data or turned
 * into call buttons: real() returns the value only when it looks real.
 */
const PLACEHOLDER = /placeholder|प्लेसहोल्डर|XXXX|example\.org/i;

export const real = (s?: string | null): string | undefined => (s && !PLACEHOLDER.test(s) ? s : undefined);

/** A 10-digit Indian mobile/landline as +91 E.164, or undefined if it isn't one (placeholders included). */
export function indianE164(s?: string | null): string | undefined {
  const digits = real(s)?.replace(/\D/g, "");
  if (!digits) return undefined;
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.replace(/^0/, "");
  return local.length === 10 ? `+91${local}` : undefined;
}
