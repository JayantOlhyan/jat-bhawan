import { NextResponse, type NextRequest } from "next/server";
import { getAdmin } from "@/lib/admin-auth";
import { serviceClient } from "@/lib/supabase/server";

const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" };
const FOLDERS = new Set(["gallery", "members", "committee", "brand", "invitations", "news"]);
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Admin image upload into the public "site" Storage bucket.
 * multipart/form-data: file, folder (gallery | members | committee | brand | invitations | news).
 * Returns { url, path }.
 */
export async function POST(request: NextRequest) {
  if (!(await getAdmin())) return NextResponse.json({ error: "Admin sign-in required" }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "gallery");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!FOLDERS.has(folder)) return NextResponse.json({ error: "Unknown folder" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a JPEG, PNG, WebP or AVIF image" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image is larger than 10 MB" }, { status: 400 });

  const path = `${folder}/${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const storage = serviceClient().storage.from("site");
  const { error } = await storage.upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ path, url: storage.getPublicUrl(path).data.publicUrl });
}
