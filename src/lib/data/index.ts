import { isLive } from "../supabase/env";
import type { Repos } from "./repos";
import { createMockRepos } from "./mock/repos";
import { createRemoteRepos } from "./remote";

/**
 * The single swap point for the data layer.
 *
 * Demo (no Supabase env): MockRepos. Server = seed only; browser = seed +
 * localStorage overlay + BroadcastChannel live updates.
 *
 * Live (NEXT_PUBLIC_SUPABASE_URL + anon key set): every call goes through the
 * `repoCall` server action (src/lib/data/gateway.ts), which resolves the
 * signed-in admin on the server and runs the Supabase implementation with
 * the service role. The browser never talks to tables directly.
 */

let serverRepos: (Repos & { reset(): void }) | null = null;
let browserRepos: (Repos & { reset(): void }) | null = null;

export function getRepos(): Repos & { reset(): void } {
  if (isLive) {
    if (typeof window === "undefined") return createRemoteRepos({ server: true });
    return (browserRepos ??= createRemoteRepos());
  }
  if (typeof window === "undefined") {
    return (serverRepos ??= createMockRepos(false));
  }
  return (browserRepos ??= createMockRepos(true));
}

export { isLive };
export type { Repos } from "./repos";
