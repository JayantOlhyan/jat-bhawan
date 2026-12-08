import { z } from "zod";

/**
 * Digital invitations: the office writes every word (both languages) in
 * Admin → Invitations. These rules match the checks in 0014_invitations.sql.
 */

export const INVITE_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isInviteSlug(s: string): boolean {
  return s.length >= 3 && s.length <= 60 && INVITE_SLUG_RE.test(s);
}

/** "Bhawan Inauguration 2026!" → "bhawan-inauguration-2026". Hindi-only text gives "" (type the address part). */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

/** IST wall clock ("2026-12-13T10:30", as a datetime-local input gives it) → ISO instant. */
export function fromIstInput(v: string): string {
  return new Date(`${v}:00+05:30`).toISOString();
}

/** ISO instant → IST wall clock for a datetime-local input. */
export function toIstInput(iso: string): string {
  return new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16);
}

const optionalUrl = (re: RegExp) =>
  z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || re.test(v), "url")
    .optional()
    .transform((v) => (v ? v : undefined));

export const invitationInputSchema = z.object({
  slug: z.string().trim().refine(isInviteSlug, "slug"),
  titleHi: z.string().trim().min(1).max(150),
  titleEn: z.string().trim().min(1).max(150),
  bodyHi: z.string().trim().max(4000),
  bodyEn: z.string().trim().max(4000),
  eventAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "date").transform((v) => new Date(v).toISOString()),
  venueHi: z.string().trim().max(200),
  venueEn: z.string().trim().max(200),
  mapUrl: optionalUrl(/^https:\/\/\S+$/),
  cover: optionalUrl(/^https?:\/\/\S+$/),
  isPublished: z.boolean(),
});

export type InvitationInput = z.input<typeof invitationInputSchema>;
