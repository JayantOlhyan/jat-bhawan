import "server-only";
import { revalidateTag } from "next/cache";

/**
 * The public donation list (donor wall, ticker, tier counts) is read from the
 * Next data cache under this tag, so a page view does not re-read every
 * verified donation from the database. Anything that changes what that list
 * shows calls revalidateDonations().
 */
export const DONATIONS_TAG = "donations";

/** Drops the cached list now: the next read waits for fresh data, never stale. */
export function revalidateDonations() {
  revalidateTag(DONATIONS_TAG, { expire: 0 });
}

/**
 * Small, rarely changed site data that nearly every page reads (tiers, funds,
 * the trust's details, the admin's text edits) is cached under this tag, so a
 * page rendered per request (donor wall, receipts) does not wait on a database
 * round trip for each. Every admin change that re-renders the site
 * (REVALIDATES_SITE in rpc.ts, and /api/revalidate) calls revalidateSite().
 */
export const SITE_TAG = "site";

export function revalidateSite() {
  revalidateTag(SITE_TAG, { expire: 0 });
}
