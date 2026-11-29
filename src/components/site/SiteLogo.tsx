/**
 * The Trust's mark, the same in both languages and everywhere it appears: a maroon disc, a brass
 * ring, and ज. The favicon, app icons, share image and page transition draw this same mark.
 */
export const LOGO_LETTER = "ज";

/** Round logo placeholder until the Trust's own mark arrives. */
export function SiteLogo({ size = 44, tone = "maroon" }: { size?: number; tone?: "maroon" | "ivory" }) {
  const fill = tone === "maroon" ? "bg-maroon text-ivory" : "bg-ivory text-maroon";
  return (
    <span
      aria-hidden="true"
      lang="hi"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-heading leading-none ring-2 ring-brass ring-offset-2 ${
        tone === "maroon" ? "ring-offset-ivory" : "ring-offset-maroon"
      } ${fill}`}
      style={{ width: size, height: size, fontSize: size * 0.48 }}
    >
      <span className="translate-y-[0.06em]">{LOGO_LETTER}</span>
    </span>
  );
}
