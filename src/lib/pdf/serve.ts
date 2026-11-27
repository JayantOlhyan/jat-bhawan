import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import { getRepos } from "../data";
import type { Repos } from "../data/repos";
import { createSupabaseRepos } from "../data/supabase/repos";
import type { AdminUser } from "../data/types";
import { isLive } from "../supabase/env";
import { adminSession, serviceClient } from "../supabase/server";

/** Repos for PDF routes: live → service role with the caller's admin (or none); demo → mock. */
export async function pdfRepos(): Promise<{ repos: Repos; admin: AdminUser | null }> {
  if (!isLive) return { repos: getRepos(), admin: null };
  const s = await adminSession();
  const admin = s.state === "ok" ? s.admin : null;
  return { repos: createSupabaseRepos(serviceClient(), admin), admin };
}

export function siteOrigin(req: Request): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
}

export async function pdfResponse(doc: Promise<ReactElement> | ReactElement, filename: string, opts: { private?: boolean } = {}): Promise<Response> {
  const buf = await renderToBuffer((await doc) as Parameters<typeof renderToBuffer>[0]);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": opts.private ? "private, no-store" : "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}

export const notFound = () => new Response("Not found", { status: 404 });
