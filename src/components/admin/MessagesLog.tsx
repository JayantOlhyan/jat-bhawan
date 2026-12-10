"use client";

import { useState } from "react";
import { useLiveQuery } from "@/lib/data/hooks";
import type { OutgoingMessage } from "@/lib/data/types";
import { formatDate } from "@/lib/format";

const STYLE = {
  sent: "bg-success-tint text-success border-success",
  failed: "bg-error-tint text-error border-error",
  skipped: "bg-sand text-ink-soft border-line",
} as const;

export function MessageRow({ m }: { m: OutgoingMessage }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line/60 py-2">
      <span className={`rounded border px-2 text-[0.85rem] font-semibold ${STYLE[m.status]}`}>{m.status}</span>
      <span className="font-medium">{m.channel === "whatsapp" ? "WhatsApp" : "SMS"}</span>
      <span className="tabular-nums">{m.toNumber}</span>
      <span className="text-ink-soft">{formatDate("en", m.createdAt, { month: "short", hour: "numeric", minute: "2-digit" })}</span>
      {m.error && <span className="basis-full text-[0.9rem] text-error">{m.error}</span>}
    </li>
  );
}

/** Receipt messages for one donation, with "Send again". */
export function DonationMessages({ donationId }: { donationId: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const list = useLiveQuery<OutgoingMessage[] | null>((r) => r.donations.messages(donationId), [donationId, tick], ["donations"], null);

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/admin/donations/${donationId}/send-receipt`, { method: "POST" });
      const json = (await res.json()) as { sent: boolean; channel?: string; reason?: string };
      setNote(json.sent ? `Sent by ${json.channel === "whatsapp" ? "WhatsApp" : "SMS"}.` : `Not sent: ${json.reason ?? "unknown error"}.`);
    } finally {
      setBusy(false);
      setTick((n) => n + 1);
    }
  };

  return (
    <div className="space-y-3">
      {!list ? (
        <p className="text-ink-soft">Loading…</p>
      ) : list.length === 0 ? (
        <p className="text-ink-soft">No receipt message has been sent for this donation yet.</p>
      ) : (
        <ul>{list.map((m) => <MessageRow key={m.id} m={m} />)}</ul>
      )}
      {note && <p role="status" className="font-medium">{note}</p>}
      <button type="button" className="btn btn-primary" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send receipt now"}</button>
    </div>
  );
}

/** Approval messages (member number + card) for one member, with "Send card now". */
export function MemberMessages({ memberId }: { memberId: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const list = useLiveQuery<OutgoingMessage[] | null>((r) => r.membership.messages(memberId), [memberId, tick], ["membership"], null);

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/admin/members/${memberId}/send-card`, { method: "POST" });
      const json = (await res.json()) as { sent: boolean; channel?: string; reason?: string };
      setNote(json.sent ? `Sent by ${json.channel === "whatsapp" ? "WhatsApp" : "SMS"}.` : `Not sent: ${json.reason ?? "unknown error"}.`);
    } finally {
      setBusy(false);
      setTick((n) => n + 1);
    }
  };

  return (
    <div className="space-y-2">
      {!list ? (
        <p className="text-ink-soft">Loading…</p>
      ) : list.length === 0 ? (
        <p className="text-ink-soft">No card message has been sent to this member yet.</p>
      ) : (
        <ul>{list.map((m) => <MessageRow key={m.id} m={m} />)}</ul>
      )}
      {note && <p role="status" className="font-medium">{note}</p>}
      <button type="button" className="btn btn-outline min-h-10" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send card now"}</button>
    </div>
  );
}
