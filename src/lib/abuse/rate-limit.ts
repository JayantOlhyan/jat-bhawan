import "server-only";
import { createHash } from "node:crypto";
import { serviceClient } from "../supabase/server";

/** Public writes the limiter counts. "login" counts failed admin sign-ins. */
export type LimitedAction = "enquiry" | "donate" | "membership" | "booking_pay" | "login" | "verify";

export interface Rule {
  key: string;
  limit: number;
  window_seconds: number;
}

/** 5 per IP per 10 minutes and 20 per mobile per day, for each public form. */
export const PUBLIC_LIMITS = {
  ip: { limit: 5, windowSeconds: 10 * 60 },
  mobile: { limit: 20, windowSeconds: 24 * 60 * 60 },
} as const;

/** Hashed, so the table never holds a raw IP address or mobile number. */
export function limitKey(action: LimitedAction, kind: "ip" | "mobile", value: string): string {
  const salt = process.env.RATE_LIMIT_SALT ?? "jat-bhawan";
  return `${action}:${kind}:${createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 32)}`;
}

export function publicRules(action: Exclude<LimitedAction, "login" | "verify">, ip: string, mobile?: string): Rule[] {
  const rules: Rule[] = [{ key: limitKey(action, "ip", ip), limit: PUBLIC_LIMITS.ip.limit, window_seconds: PUBLIC_LIMITS.ip.windowSeconds }];
  if (mobile) rules.push({ key: limitKey(action, "mobile", mobile), limit: PUBLIC_LIMITS.mobile.limit, window_seconds: PUBLIC_LIMITS.mobile.windowSeconds });
  return rules;
}

/** Admin sign-in: 5 wrong passwords from one IP within 15 minutes, then refused until they age out (15 minutes). */
export const LOGIN_LIMIT = { limit: 5, windowSeconds: 15 * 60 } as const;

export function loginRules(ip: string): Rule[] {
  return [{ key: limitKey("login", "ip", ip), limit: LOGIN_LIMIT.limit, window_seconds: LOGIN_LIMIT.windowSeconds }];
}

/** /verify answers by receipt number, which is guessable: 30 lookups per IP per 10 minutes. */
export const VERIFY_LIMIT = { limit: 30, windowSeconds: 10 * 60 } as const;

export function verifyRules(ip: string): Rule[] {
  return [{ key: limitKey("verify", "ip", ip), limit: VERIFY_LIMIT.limit, window_seconds: VERIFY_LIMIT.windowSeconds }];
}

/** The caller's IP: Netlify's own header first, then the first X-Forwarded-For hop. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-nf-client-connection-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

/**
 * Records a hit and says whether the request may go ahead. With `record: false`
 * it only checks. If the limiter itself fails (database blip, migration 0010
 * not applied yet) the request is allowed and the error logged: a donation is
 * never refused because the counter is down.
 */
export async function rateLimit(rules: Rule[], opts: { record?: boolean } = {}): Promise<{ ok: boolean }> {
  try {
    const { data, error } = await serviceClient().rpc("rate_limit", { p_rules: rules, p_record: opts.record ?? true });
    if (error) throw new Error(error.message);
    return { ok: data == null };
  } catch (e) {
    console.error("rate limiter unavailable, allowing:", e instanceof Error ? e.message : e);
    return { ok: true };
  }
}

/** The body every limited endpoint answers with (the forms show their own translated text). */
export const RATE_LIMITED = { error: "Too many attempts. Please try again later.", code: "rate_limited" } as const;
