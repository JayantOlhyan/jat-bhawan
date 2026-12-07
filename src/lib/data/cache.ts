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
