import { NextResponse, type NextRequest } from "next/server";
import { isLive, PRIVATE_BUCKET } from "@/lib/supabase/env";
import { serviceClient } from "@/lib/supabase/server";
import { CONTENT_TYPE, MAX_UPLOAD_BYTES, rateLimited, sniffImage } from "@/lib/upload";

/**
 * Applicant photo → PRIVATE bucket (applications/<uuid>.<ext>). The path is
 * returned and sent with the application; it becomes public only if the
 * committee approves and the applicant agreed to be listed.
 */
export async function POST(request: NextRequest) {
  if (!isLive) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const ip = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (rateLimited(`photo:${ip}`, 10, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "size" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return NextResponse.json({ error: "type" }, { status: 415 });

  const path = `applications/${crypto.randomUUID()}.${kind}`;
  const { error } = await serviceClient().storage.from(PRIVATE_BUCKET).upload(path, bytes, { contentType: CONTENT_TYPE[kind] });
  if (error) return NextResponse.json({ error: "upload" }, { status: 500 });
  return NextResponse.json({ path });
}
