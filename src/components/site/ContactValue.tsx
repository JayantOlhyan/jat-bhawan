import { indianE164, real } from "@/lib/real";

/**
 * A trust contact detail. While the office has not supplied it (still a seed
 * placeholder such as 98XXXXXX00, office@example.org or "[पता: …]"), it shows
 * a muted "Coming soon" and never a tel:/mailto: link.
 */
export function ContactValue({ kind, value, comingSoon, linkClassName = "", mutedClassName = "text-muted" }: {
  kind: "phone" | "email" | "text";
  value: string;
  comingSoon: string;
  linkClassName?: string;
  mutedClassName?: string;
}) {
  const v = real(value)?.trim();
  if (!v) return <span className={`font-normal ${mutedClassName}`} data-coming-soon>{comingSoon}</span>;
  if (kind === "phone") {
    const tel = indianE164(v);
    return tel ? <a href={`tel:${tel}`} className={linkClassName}>{v}</a> : <>{v}</>;
  }
  if (kind === "email") return <a href={`mailto:${v}`} className={`break-all ${linkClassName}`}>{v}</a>;
  return <>{v}</>;
}
