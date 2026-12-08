/**
 * The Jat Samaj emblem (gear, "JUSTICE ACTION TRUTH", sun, crossed rifle and plough, जाट समाज),
 * the same in both languages and everywhere it appears. Traced from the Trust's artwork to
 * public/brand/jat-samaj-emblem*.svg; the favicon, app icons and share image are made from it
 * (see design/emblem/README.md).
 *
 * A plain <img> rather than a CSS mask so it also prints (receipts, member cards, their PDFs).
 * Decorative wherever the Trust's name sits beside it, so the alt text is empty by default.
 */
export const EMBLEM_SRC = {
  /** The original black mark: the default on ivory and white. */
  black: "/brand/jat-samaj-emblem.svg",
  /** Site maroon (#7A1F1F), for places where black would be too heavy. */
  maroon: "/brand/jat-samaj-emblem-maroon.svg",
  /** Ivory, on the maroon footer: the inner disc shows the maroon through. */
  ivory: "/brand/jat-samaj-emblem-ivory.svg",
} as const;

export function SiteLogo({
  size = 44,
  tone = "black",
  alt = "",
  className = "",
}: {
  size?: number;
  tone?: keyof typeof EMBLEM_SRC;
  alt?: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small static SVG; next/image adds nothing and must also print
    <img
      src={EMBLEM_SRC[tone]}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      width={size}
      height={size}
      decoding="async"
      className={`shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
