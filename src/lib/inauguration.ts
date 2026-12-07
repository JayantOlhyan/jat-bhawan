import { istDateKey } from "./fy";

/**
 * True once the inauguration day (an ISO date, "2026-12-13", editable in
 * Admin → Website text as Home.inaugurationDate) has passed in India time.
 * On the day itself the "Inauguration: …" line still shows. An unreadable
 * date counts as not passed, so the line stays.
 */
export function inaugurationPassed(isoDate: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim())) return false;
  return istDateKey(now) > isoDate.trim();
}
