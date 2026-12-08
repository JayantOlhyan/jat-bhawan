import Image from "next/image";
import { TIER_ART } from "@/lib/brand";

/**
 * A tier's medal: the badge art for the top three tiers, a CSS disc (sand
 * fill, brass or maroon ring) for the rest. Decorative: the tier name is
 * always written beside or below it, never inside. Every medal sits on the
 * same baseline in a square box; the patron medal's crest rises above.
 *
 * The box side is the CSS variable `--badge`. Pass `size` (px) for a fixed
 * medal, or `className` with responsive `[--badge:…]` classes and `maxSize`
 * (the largest of them, for the image's `sizes`).
 */
export function TierBadge({ tierId, size = 140, maxSize, className = "" }: { tierId: string; size?: number; maxSize?: number; className?: string }) {
  const art = TIER_ART[tierId] ?? { ring: "maroon" as const };
  const isPatron = tierId === "tier-patron";
  const largest = maxSize ?? size;
  // The images' discs fill 382 of 400 px; the patron disc only 310, so that image is drawn larger.
  const disc = "calc(var(--badge) * 0.955)";
  return (
    <span
      aria-hidden="true"
      className={`relative flex size-(--badge) shrink-0 items-end justify-center ${className}`}
      style={className ? undefined : ({ "--badge": `${size}px` } as React.CSSProperties)}
    >
      {"image" in art ? (
        <Image
          src={art.image}
          alt=""
          width={400}
          height={400}
          sizes={`${isPatron ? Math.round((largest * 382) / 310) : largest}px`}
          className="absolute bottom-0 left-1/2 h-auto max-w-none -translate-x-1/2 drop-shadow-[0_6px_10px_rgb(94_64_30/0.25)]"
          style={{ width: isPatron ? "calc(var(--badge) * 382 / 310)" : "var(--badge)" }}
        />
      ) : (
        <span
          className={`mb-[1.25%] block rounded-full border-[max(3px,0.045em)] bg-sand shadow-[inset_0_2px_6px_rgb(94_64_30/0.18),0_6px_10px_-4px_rgb(94_64_30/0.3)] ${
            art.ring === "brass" ? "border-brass" : "border-maroon"
          }`}
          style={{ width: disc, height: disc, fontSize: disc }}
        />
      )}
      <span data-sheen className="sheen rounded-full" style={{ width: disc, height: disc, inset: "auto auto 1.25% 50%", translate: "-50% 0" }}>
        <span className="sheen-bar" />
      </span>
    </span>
  );
}
