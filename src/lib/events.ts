/**
 * Hall event types. Bookings store the key ("wedding"), never a translated
 * label, so an enquiry made on the Hindi page and one made on the English page
 * read the same in the admin and in reports. Labels live in messages
 * (Enquiry.events.<key>); the English ones are repeated here for the
 * English-only admin. "rooms" is an enquiry for the guest rooms, not the hall:
 * it never marks the hall calendar (ROOMS_EVENT).
 */
export const EVENT_TYPES = ["wedding", "engagement", "bhaat", "birthday", "meeting", "rooms", "other"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const ROOMS_EVENT: EventType = "rooms";

export const EVENT_LABEL_EN: Record<EventType, string> = {
  wedding: "Wedding", engagement: "Engagement", bhaat: "Bhaat ceremony", birthday: "Birthday", meeting: "Community meeting", rooms: "Guest rooms", other: "Other",
};
const EVENT_LABEL_HI: Record<EventType, string> = {
  wedding: "विवाह", engagement: "सगाई", bhaat: "भात", birthday: "जन्मदिन", meeting: "सामाजिक बैठक", rooms: "ठहरने के लिए कमरे", other: "अन्य",
};

const BY_TEXT = new Map<string, EventType>(
  EVENT_TYPES.flatMap((k) => [[k, k], [EVENT_LABEL_EN[k].toLowerCase(), k], [EVENT_LABEL_HI[k], k]] as Array<[string, EventType]>),
);

export const isEventType = (v: string): v is EventType => (EVENT_TYPES as readonly string[]).includes(v);

/** The key for a key or a label in either language (pages opened before this change send labels); otherwise the text as given. */
export function eventKey(raw: string): string {
  const t = raw.trim();
  return BY_TEXT.get(t.toLowerCase()) ?? BY_TEXT.get(t) ?? t;
}

/** English label for the admin: a key's label, or older free text as it was entered. */
export const eventLabelEn = (v: string): string => (isEventType(v) ? EVENT_LABEL_EN[v] : v);
