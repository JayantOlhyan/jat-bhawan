import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../supabase/env";
import { publicRead, repoCall } from "./gateway";
import { QuoteError } from "./pricing";
import { BookingConflictError, type ChangeTopic, type Repos } from "./repos";

/**
 * Browser-side Repos in live mode: every method call becomes one gateway
 * server action. Errors come back typed so existing UI code (e.g. the
 * BookingConflictError check) keeps working.
 *
 * Change feed: writes from this tab notify immediately; new verified
 * donations arrive via Supabase Realtime on `ticker_events`; everything else
 * refreshes on a 30 s poll while the tab is visible.
 */

export class ForbiddenClientError extends Error {}
export class AuthClientError extends Error {}

const listeners = new Map<ChangeTopic, Set<() => void>>();
const emit = (topic: ChangeTopic) => listeners.get(topic)?.forEach((cb) => cb());

const TOPIC_OF: Record<string, ChangeTopic> = {
  donations: "donations", members: "members", committee: "committee", bookings: "bookings",
  resources: "resources", membership: "membership", content: "content", trust: "settings", admin: "settings",
};

let realtimeStarted = false;
function startRealtime() {
  if (realtimeStarted || typeof window === "undefined") return;
  realtimeStarted = true;
  try {
    const sb = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    sb.channel("ticker")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "ticker_events" }, () => emit("donations"))
      .subscribe();
  } catch (e) {
    console.warn("Realtime unavailable; falling back to polling", e);
  }
  window.setInterval(() => {
    if (document.visibilityState === "visible") listeners.forEach((_, topic) => emit(topic));
  }, 30_000);
}

/** `server`: Server Components — public reads only, no cookies (keeps pages static). */
export function createRemoteRepos(opts: { server?: boolean } = {}): Repos & { reset(): void } {
  const proxy = (repo: string) =>
    new Proxy({}, {
      get: (_t, method: string) => async (...args: unknown[]) => {
        const path = `${repo}.${method}`;
        const res = opts.server ? await publicRead(path, args) : await repoCall(path, args);
        if (!res.ok) {
          if (res.code === "conflict") throw new BookingConflictError(res.error);
          if (res.code === "quote") throw new QuoteError("dates", res.error);
          if (res.code === "forbidden") throw new ForbiddenClientError(res.error);
          if (res.code === "auth") {
            if (typeof window !== "undefined" && window.location.pathname.startsWith("/admin")) window.location.assign("/admin/login");
            throw new AuthClientError(res.error);
          }
          throw new Error(res.error);
        }
        if (/^(create|verify|markFailed|void|update|setStatus|setNote|createAdmin|save|saveRate|deleteRate|savePlan|approve|reject|set|saveInvitation|setUser|removeUser|saveFund|saveTier|request|createEnquiry|apply)$/.test(method)) {
          const topic = TOPIC_OF[repo];
          if (topic) emit(topic);
          if (repo === "membership" && method === "approve") emit("members");
        }
        return res.value;
      },
    });

  const repos = {
    donations: proxy("donations"), funds: proxy("funds"), tiers: proxy("tiers"), members: proxy("members"),
    committee: proxy("committee"), bookings: proxy("bookings"), trust: proxy("trust"), demo: proxy("demo"),
    resources: proxy("resources"), membership: proxy("membership"), content: proxy("content"), admin: proxy("admin"), verify: proxy("verify"),
    subscribe(topic: ChangeTopic, cb: () => void) {
      startRealtime();
      const set = listeners.get(topic) ?? new Set();
      set.add(cb);
      listeners.set(topic, set);
      return () => set.delete(cb);
    },
    reset() {},
  };
  return repos as unknown as Repos & { reset(): void };
}
