/**
 * The WhatsApp message a visitor sends the Treasurer after a hall or room
 * enquiry: a bold heading, then one "label: value" line per answer, always in
 * the same order. Empty answers are left out.
 */
export function enquiryMessage(title: string, lines: ReadonlyArray<readonly [label: string, value: string | number | null | undefined]>): string {
  const rows = lines
    .map(([label, value]) => [label, String(value ?? "").trim()] as const)
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`);
  return [`*${title}*`, "", ...rows].join("\n");
}
