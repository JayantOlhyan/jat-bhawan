import { NextResponse, type NextRequest } from "next/server";
import { isLive, PUBLIC_BUCKET, publicUrl } from "@/lib/supabase/env";
import { adminSession, serviceClient } from "@/lib/supabase/server";
import { ADMIN_MAX_UPLOAD_BYTES, CONTENT_TYPE, sniffImage } from "@/lib/upload";

const FOLDERS = new Set(["halls", "rooms", "members", "committee", "invitations", "gallery", "site"]);

/** Admin photo upload → public bucket. Returns the public URL. Super admins only. */
export async function POST(request: NextRequest) {
  if (!isLive) return NextResponse.json({ error: "Uploads need the live database." }, { status: 503 });
  const s = await adminSession();
  if (s.state !== "ok" || s.admin.role !== "super") return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const form = await request.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "site");
  if (!(file instanceof File) || !FOLDERS.has(folder)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (file.size > ADMIN_MAX_UPLOAD_BYTES) return NextResponse.json({ error: "Photo is larger than 10 MB." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return NextResponse.json({ error: "Only JPG, PNG or WebP photos." }, { status: 415 });

  const path = `${folder}/${crypto.randomUUID()}.${kind}`;
  const { error } = await serviceClient().storage.from(PUBLIC_BUCKET).upload(path, bytes, { contentType: CONTENT_TYPE[kind], cacheControl: "31536000" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ url: publicUrl(path), path });
}
