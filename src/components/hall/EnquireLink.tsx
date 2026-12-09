"use client";

import type { EventType } from "@/lib/events";

/** Fired on window when an EnquireLink is clicked; HallBooking listens and sets the form's event type. */
export const ENQUIRE_EVENT = "jb:enquire";
export type EnquireDetail = { eventType?: EventType };

/**
 * A link to the enquiry form on the hall page (#enquiry). With `eventType`
 * ("rooms"), the form switches to that type; without it, a form left on
 * "rooms" goes back to a hall enquiry. Without JavaScript it is a plain anchor.
 */
export function EnquireLink({ eventType, className, children }: { eventType?: EventType; className?: string; children: React.ReactNode }) {
  return (
    <a
      href="#enquiry"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent<EnquireDetail>(ENQUIRE_EVENT, { detail: { eventType } }))}
    >
      {children}
    </a>
  );
}
