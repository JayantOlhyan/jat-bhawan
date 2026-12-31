"use client";

import { CHANGES_CHANNEL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "../../supabase/config";
import { BookingConflictError, type ChangeTopic, type Repos } from "../repos";

/**
 * Browser implementation of Repos: every call is a POST to /api/rpc, which
 * runs it on the server (and checks admin rights for admin methods).
 * subscribe() listens to the Supabase Realtime broadcast channel that the
 * database triggers ping on every change, so all open browsers refresh.
 */

export class RpcError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "RpcError";
  }
}

async function rpc(method: string, args: unknown[]): Promise<unknown> {
  const res = await fetch("/api/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method, args }),
  });
  const json = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string; code?: string };
  if (!res.ok) {
    if (json.code === "booking_conflict") throw new BookingConflictError(json.error);
    if ((json.code === "auth" || json.code === "mfa") && typeof window !== "undefined" && location.pathname.startsWith("/admin")) {
      // A full reload: the session is gone (or still owes the 2-step code), so nothing on this page can be trusted.
      location.assign(json.code === "mfa" ? "/admin/mfa" : "/admin/login");
    }
    throw new RpcError(json.error ?? `Request failed (${res.status})`, res.status, json.code);
  }
  return json.result;
}

type Listener = () => void;
const listeners = new Map<ChangeTopic, Set<Listener>>();
let channelStarted = false;

/**
 * The Supabase client is a large download that no page needs in order to show
 * itself, so it comes in its own chunk once the page has loaded and the
 * browser is idle. Refresh once the channel joins to catch changes made
 * between the initial page read and the subscription, including after reconnecting.
 */
function startChannel() {
  if (channelStarted) return;
  channelStarted = true;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;
  const connect = () => {
    import("../../supabase/browser").then(({ browserClient }) => {
      const supabase = browserClient();
      if (!supabase) return;
      const emit = (topic: ChangeTopic) => listeners.get(topic)?.forEach((cb) => cb());
      const channel = supabase.channel(CHANGES_CHANNEL);
      (["donations", "bookings", "members", "committee", "settings", "content", "membership"] as const).forEach((topic) =>
        channel.on("broadcast", { event: topic }, () => emit(topic)),
      );
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") listeners.forEach((callbacks) => callbacks.forEach((cb) => cb()));
      });
    }, (err: unknown) => console.error(err));
  };
  const idle = () => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(connect, { timeout: 4000 });
    else window.setTimeout(connect, 1500);
  };
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

/** Local writes refresh this tab at once, without waiting for the broadcast. */
const WRITE_TOPICS: Record<string, ChangeTopic> = {
  donations: "donations", bookings: "bookings", members: "members", committee: "committee",
  trust: "settings", funds: "settings", tiers: "settings", content: "content", photos: "content", admin: "donations", membership: "membership", invitations: "content", news: "content",
};
const READ_PREFIXES = ["list", "get", "latest", "public", "pending", "new", "messages", "overrides", "sample", "recent", "totals", "plans", "applications", "photo", "card"];

export function createHttpRepos(): Repos {
  const group = (name: string) =>
    new Proxy({}, {
      get: (_t, method: string) => async (...args: unknown[]) => {
        const result = await rpc(`${name}.${method}`, args);
        if (!READ_PREFIXES.some((p) => method.startsWith(p))) {
          const topic = WRITE_TOPICS[name];
          if (topic) listeners.get(topic)?.forEach((cb) => cb());
        }
        return result;
      },
    });

  return {
    donations: group("donations"),
    funds: group("funds"),
    tiers: group("tiers"),
    members: group("members"),
    committee: group("committee"),
    bookings: group("bookings"),
    trust: group("trust"),
    content: group("content"),
    photos: group("photos"),
    admin: group("admin"),
    membership: group("membership"),
    invitations: group("invitations"),
    news: group("news"),
    subscribe(topic: ChangeTopic, cb: () => void) {
      startChannel();
      let set = listeners.get(topic);
      if (!set) listeners.set(topic, (set = new Set()));
      set.add(cb);
      return () => set.delete(cb);
    },
  } as unknown as Repos;
}
