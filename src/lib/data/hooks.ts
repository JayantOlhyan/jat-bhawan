"use client";

import { useEffect, useRef, useState } from "react";
import { getRepos, type Repos } from ".";
import type { ChangeTopic } from "./repos";

export interface LiveQueryOptions {
  /**
   * Whether to re-check `initial` once after mount:
   *  - true (default): at once, for an `initial` that may be a placeholder.
   *  - "idle": once the browser is idle, for server-rendered data that only
   *    needs a freshness check (cached HTML, the client router cache), so the
   *    request never competes with the page's own loading.
   *  - false: never; `initial` is rendered for each request, so it is current,
   *    and when `deps` change the new `initial` (rendered for them) is shown.
   */
  refetchOnMount?: boolean | "idle";
}

/** Runs `cb` once the browser is idle (or after `timeout` ms at the latest). */
function whenIdle(cb: () => void, timeout = 3000): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(cb, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(cb, 200);
  return () => window.clearTimeout(id);
}

/**
 * Runs `query` against the browser repos when `deps` change and whenever one
 * of `topics` changes (this tab or another), plus once after mount (see
 * `refetchOnMount`). Starts from `initial`, which is usually the
 * server-rendered result, so there is no loading flash. A result equal to
 * what is shown is dropped, so a change ping that changed nothing here
 * re-renders nothing.
 */
export function useLiveQuery<T>(
  query: (repos: Repos) => Promise<T>,
  deps: readonly unknown[],
  topics: readonly ChangeTopic[],
  initial: T,
  { refetchOnMount = true }: LiveQueryOptions = {},
): T {
  const depsKey = JSON.stringify(deps);
  const topicsKey = topics.join(",");

  const [state, setState] = useState({ key: depsKey, data: initial });
  let data = state.data;
  if (state.key !== depsKey) {
    // New deps. A per-request page brings its result for them as `initial`; otherwise
    // the current data stays until the query for the new deps answers.
    if (refetchOnMount === false) data = initial;
    setState({ key: depsKey, data });
  }
  const dataRef = useRef(data);
  const queryRef = useRef(query);
  useEffect(() => {
    dataRef.current = data;
    queryRef.current = query;
  });

  const mounted = useRef(false);
  useEffect(() => {
    let alive = true;
    const repos = getRepos();
    let shown = JSON.stringify(dataRef.current);
    // Only the newest answer counts; an older one that arrives late is ignored.
    let seq = 0;
    const run = () => {
      const mine = ++seq;
      queryRef.current(repos).then(
        (v) => {
          if (!alive || mine !== seq) return;
          const json = JSON.stringify(v);
          if (json === shown) return;
          shown = json;
          setState({ key: depsKey, data: v });
        },
        (err: unknown) => console.error(err),
      );
    };
    const first = !mounted.current;
    mounted.current = true;
    let cancelIdle = () => {};
    if (refetchOnMount === false) {
      // `initial` is current for these deps.
    } else if (first && refetchOnMount === "idle") {
      cancelIdle = whenIdle(run);
    } else {
      run();
    }
    const unsubs = topicsKey.split(",").map((t) => repos.subscribe(t as ChangeTopic, run));
    return () => {
      alive = false;
      cancelIdle();
      unsubs.forEach((u) => u());
    };
  }, [depsKey, topicsKey, refetchOnMount]);

  return data;
}
