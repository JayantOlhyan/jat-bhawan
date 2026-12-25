/**
 * The one place that names files under public/brand/. Components import from
 * here, so swapping an icon or a badge is a one-line change.
 */
const BASE = "/brand";

export const brand = {
  heroBg: `${BASE}/hero-bg.webp`,
  heroFg: `${BASE}/hero-fg.webp`,
  /**
   * hero-fg.webp is a 2880 × 1621 transparent layer that is empty apart from
   * two parts. The page draws only those two crops (cut from it at these
   * pixel boxes), placed back at the same spot: far fewer bytes, and a
   * transparent full-width box never becomes the page's largest paint.
   * To change the art, replace hero-fg.webp and re-cut the two crops.
   */
  heroFgParts: [
    { src: `${BASE}/hero-fg-diyas.webp`, box: [1530, 1390, 2736, 1621] },
    { src: `${BASE}/hero-fg-strand.webp`, box: [2672, 0, 2780, 400] },
  ] as const,
  /**
   * Cut-out render or photo of the building. next.config.ts checks at build
   * time whether public/brand/hero-building.webp exists; null shows the
   * arched placeholder frame instead.
   */
  heroBuilding: process.env.NEXT_PUBLIC_HERO_BUILDING || null,
  /** Until that cut-out exists, the real photo of the front fills the arched frame. */
  heroPhoto: "/photos/hero-front.webp",
  /** Miniature illustration of the Bhawan (home hall card). */
  hallIcon: `${BASE}/hall-icon.webp`,
} as const;

export const heroBuilding: string | null = brand.heroBuilding;

export const ICONS = {
  diya: `${BASE}/icons/diya.webp`,
  kalash: `${BASE}/icons/kalash.webp`,
  toran: `${BASE}/icons/toran.webp`,
  receipt: `${BASE}/icons/receipt.webp`,
  calendar: `${BASE}/icons/calendar.webp`,
  coinOffering: `${BASE}/icons/coin-offering.webp`,
  wheat: `${BASE}/icons/wheat.webp`,
} as const;
export type IconName = keyof typeof ICONS;

/**
 * Badge art per tier id (tiers 4 and 5: design/tiers/make.py). A tier added in
 * the admin has none: TierBadge draws a plain disc with the ring colour given here.
 */
export const TIER_ART: Record<string, { image: string } | { ring: "brass" | "maroon" }> = {
  "tier-patron": { image: `${BASE}/tiers/tier-1.webp` },
  "tier-grand": { image: `${BASE}/tiers/tier-2.webp` },
  "tier-benefactor": { image: `${BASE}/tiers/tier-3.webp` },
  "tier-supporter": { image: `${BASE}/tiers/tier-4.webp` },
  "tier-donor": { image: `${BASE}/tiers/tier-5.webp` },
};

/**
 * Where the six diya flames sit in hero-fg.webp, as fractions of the image
 * (2880 × 1621). The flicker glows are placed on these points.
 */
export const HERO_FG_SIZE = { width: 2880, height: 1621 } as const;
export const DIYA_FLAMES = [0.5625, 0.633, 0.7035, 0.776, 0.8465, 0.917].map((x) => ({ x, y: 0.885 }));

/**
 * The story photo (the building front, 16:9) shows at 4:3 (home) and 3:4
 * (about): this keeps the decorated entrance and the floors above it in frame
 * at both crops.
 */
export const STORY_FOCUS = "47% 50%";

/** Where the diya flame sits in brand/scenes/not-found.webp (768 × 768), as fractions; the glow is placed on it. */
export const NOT_FOUND_FLAME = { x: 0.411, y: 0.675 } as const;

/** A cusped jharokha arch in a 100 × 150 box (hero frame, OG image). */
export const JHAROKHA_ARCH =
  "M4 149 V62 C4 46 12 36 22 30 C26 18 36 10 50 3 C64 10 74 18 78 30 C88 36 96 46 96 62 V149 Z";

/** The inner arch (the outer one shrunk to 92% about its middle), leaving a sand border inside the brass line. */
export const JHAROKHA_INNER = "translate(50 76) scale(0.92) translate(-50 -76)";

/** CSS mask that cuts a photo to the inner arch; with mask-size 100% 100% it stretches with its box. */
export const JHAROKHA_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150" preserveAspectRatio="none"><path transform="${JHAROKHA_INNER}" d="${JHAROKHA_ARCH}"/></svg>`,
)}")`;

/** Inline style that applies JHAROKHA_MASK (with the -webkit- prefix Safari still needs). */
export const JHAROKHA_MASK_STYLE = {
  maskImage: JHAROKHA_MASK,
  WebkitMaskImage: JHAROKHA_MASK,
  maskSize: "100% 100%",
  WebkitMaskSize: "100% 100%",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
} as const;
