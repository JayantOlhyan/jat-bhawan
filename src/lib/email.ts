import "server-only";

/**
 * Bilingual transactional email via Resend's HTTP API (no SDK). Without
 * RESEND_API_KEY it logs and does nothing, so the site works before email is
 * set up. Never throws: an email failure must not undo a payment or approval.
 */

const FROM = process.env.EMAIL_FROM ?? "Jat Bhawan <office@example.org>";

export async function sendEmail(msg: { to: string; subject: string; html: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email] skipped (no RESEND_API_KEY): ${msg.subject} → ${msg.to.replace(/(.).+@/, "$1***@")}`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [msg.to], subject: msg.subject, html: msg.html }),
    });
    if (!res.ok) console.error("[email] failed", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("[email] error", e);
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Simple, readable layout: Hindi first, English below, one button per link. */
export function layout(opts: { trustHi: string; trustEn: string; hi: string[]; en: string[]; links: { label: string; url: string }[] }): string {
  const p = (t: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5">${esc(t)}</p>`;
  const btn = (l: { label: string; url: string }) =>
    `<a href="${esc(l.url)}" style="display:inline-block;margin:4px 8px 4px 0;padding:10px 16px;background:#7a1f2b;color:#fff;text-decoration:none;border-radius:999px">${esc(l.label)}</a>`;
  return `<!doctype html><html><body style="margin:0;background:#faf6ee;font-family:Mukta,Arial,sans-serif;color:#2a2420">
<div style="max-width:560px;margin:0 auto;padding:24px">
<h1 style="font-size:22px;color:#7a1f2b;margin:0">${esc(opts.trustHi)}</h1><p style="margin:0 0 16px;color:#6b5f55">${esc(opts.trustEn)}</p>
<div lang="hi">${opts.hi.map(p).join("")}</div>
<div>${opts.links.map(btn).join("")}</div>
<hr style="border:0;border-top:1px solid #e6dccb;margin:20px 0">
<div lang="en">${opts.en.map(p).join("")}</div>
</div></body></html>`;
}
