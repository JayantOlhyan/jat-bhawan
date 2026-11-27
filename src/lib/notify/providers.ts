import "server-only";

/**
 * Outgoing message providers. Each returns { ok, ref } or { ok: false, error },
 * and never throws for a provider-side failure, so the caller can fall back.
 *
 * WhatsApp: Meta WhatsApp Business Cloud API, template messages only (a
 *   business may message a donor first only with an approved template).
 * SMS: MSG91 Flow API with a DLT-approved template (required in India).
 */

export type SendResult = { ok: true; ref?: string } | { ok: false; error: string };

/** "9876543210" → "919876543210" (both providers want the country code). */
export const withCountryCode = (mobile10: string) => `91${mobile10}`;

// ── WhatsApp ──────────────────────────────────────────────────────────────
export const whatsappConfigured = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

export interface WhatsAppTemplate {
  name: string;
  language: string;
  /** Header document (the receipt PDF), when the template has a document header. */
  document?: { link: string; filename: string };
  /** Values for {{1}}, {{2}}, … in the template body, in order. */
  body: string[];
  /** Value appended to a URL button's dynamic suffix, when the template has one. */
  urlButtonSuffix?: string;
}

export async function sendWhatsApp(to10: string, t: WhatsAppTemplate): Promise<SendResult> {
  const version = process.env.WHATSAPP_API_VERSION || "v23.0";
  const components: unknown[] = [];
  if (t.document) components.push({ type: "header", parameters: [{ type: "document", document: t.document }] });
  if (t.body.length) components.push({ type: "body", parameters: t.body.map((text) => ({ type: "text", text })) });
  if (t.urlButtonSuffix) components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: t.urlButtonSuffix }] });
  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: withCountryCode(to10),
        type: "template",
        template: { name: t.name, language: { code: t.language }, components },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
    if (!res.ok) return { ok: false, error: json.error?.message ?? `WhatsApp HTTP ${res.status}` };
    return { ok: true, ref: json.messages?.[0]?.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ── SMS (MSG91) ───────────────────────────────────────────────────────────
export const smsConfigured = () => !!process.env.MSG91_AUTH_KEY;

/** `vars` keys must match the ##variables## in the DLT template configured in MSG91. */
export async function sendSms(to10: string, templateId: string, vars: Record<string, string>): Promise<SendResult> {
  try {
    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: { authkey: process.env.MSG91_AUTH_KEY ?? "", "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ template_id: templateId, short_url: "1", recipients: [{ mobiles: withCountryCode(to10), ...vars }] }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    if (!res.ok || json.type === "error") return { ok: false, error: json.message ?? `MSG91 HTTP ${res.status}` };
    return { ok: true, ref: json.message };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
