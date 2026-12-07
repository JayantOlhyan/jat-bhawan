import "server-only";

/** True while `next build` pre-renders pages. */
export const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

/**
 * Reads data for something every page shows (the footer's trust details).
 * During `next build` a failed read must not fail the whole build: it logs a
 * warning and uses the built-in defaults instead; the page is fixed by the
 * next re-render (an admin save, the hourly revalidate, or a redeploy).
 * At run time the error is thrown as usual, so a failed re-render keeps the
 * last good page rather than caching the defaults.
 */
export async function orBuildDefault<T>(what: string, read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (e) {
    if (!isBuildPhase()) throw e;
    console.warn(`⚠ build: ${what} could not be read (${e instanceof Error ? e.message : String(e)}); using the built-in defaults.`);
    return fallback;
  }
}
