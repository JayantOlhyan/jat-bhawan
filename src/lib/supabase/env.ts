/** Live mode = Supabase configured. Without it the site runs on the demo mock data. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isLive = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const PUBLIC_BUCKET = "public-media";
export const PRIVATE_BUCKET = "private-docs";

export function publicUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//.test(path) || path.startsWith("/")) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/${path}`;
}
