import { z } from "zod";

/**
 * Cheap bot checks sent with every public form:
 *  - `website`: a field people never see (a honeypot); a bot that fills it is
 *    answered as if it worked, and nothing is stored;
 *  - `startedAt`: when the form was shown (ms); a submit under 3 s is a bot.
 * The forms wait out the 3 s themselves, so a person is never caught.
 */
export const MIN_FILL_MS = 3000;

export const formGuardSchema = z
  .object({ website: z.string().max(200).optional(), startedAt: z.number().int().nonnegative().optional() })
  .partial();
export type FormGuard = z.infer<typeof formGuardSchema>;

/** "bot" when the honeypot is filled or the form came back too fast. A missing guard (an old page) passes. */
export function judgeFormGuard(raw: unknown, now: number = Date.now()): "ok" | "bot" {
  if (raw == null) return "ok";
  const g = formGuardSchema.safeParse(raw);
  if (!g.success) return "bot";
  if (g.data.website?.trim()) return "bot";
  if (g.data.startedAt !== undefined && now - g.data.startedAt < MIN_FILL_MS) return "bot";
  return "ok";
}
