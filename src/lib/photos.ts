/**
 * The Bhawan's real photographs (taken 23 Nov 2026), web-sized in public/photos/.
 * Each photo's caption is in messages under Gallery.photos.<id>; each section's
 * heading under Gallery.sections.<section>. To add a photo: drop the .webp into
 * public/photos/, add a line here and a caption in both message files.
 */
export type PhotoSection = "building" | "mural" | "hall" | "rooms" | "floors" | "terrace" | "washrooms" | "community";

export type Photo = {
  id: string;
  width: number;
  height: number;
  /** Where to keep the subject when the photo is cropped into a tile. */
  focus?: string;
};

const L = { width: 2000, height: 1125 } as const; // landscape
const P = { width: 1125, height: 2000 } as const; // portrait

export const PHOTO_SECTIONS: { section: PhotoSection; photos: Photo[] }[] = [
  {
    section: "building",
    photos: [
      { id: "building-front-2", ...L },
      { id: "building-front-tall", ...P, focus: "50% 40%" },
      { id: "building-front", ...L },
      { id: "signboard", ...L },
      { id: "entrance", ...L },
      { id: "entrance-sign", ...L },
      { id: "entrance-banner", ...L },
      { id: "entrance-banner-2", ...L },
    ],
  },
  {
    section: "mural",
    photos: [
      { id: "mural-close", ...L },
      { id: "mural-wide", ...L },
      { id: "mural", ...L },
    ],
  },
  {
    section: "hall",
    photos: [
      { id: "hall-wide", ...L },
      { id: "hall-seating", ...L },
      { id: "hall-floor", ...L },
      { id: "hall-windows", ...L },
    ],
  },
  {
    section: "rooms",
    photos: [
      { id: "room-twin", ...L },
      { id: "room-bed", ...L },
      { id: "room-single", ...L },
      { id: "room-bath", ...P, focus: "50% 60%" },
      { id: "room-washbasin", ...P, focus: "50% 55%" },
      { id: "room-doors-4-5", ...L },
      { id: "room-door-6", ...L },
      { id: "corridor-rooms", ...L },
    ],
  },
  {
    section: "floors",
    photos: [
      { id: "lobby-lifts", ...L },
      { id: "lobby-stairs", ...L },
      { id: "lifts", ...L },
      { id: "lobby-terrace-view", ...L },
      { id: "corridor-upper", ...L },
      { id: "corridor-upper-2", ...L },
    ],
  },
  {
    section: "terrace",
    photos: [
      { id: "terrace-panorama", width: 3200, height: 644 },
      { id: "terrace", ...L },
      { id: "terrace-corner", ...L },
    ],
  },
  {
    section: "washrooms",
    photos: [
      { id: "washroom-basins", ...L },
      { id: "washroom-gents", ...L },
      { id: "washroom-doors", ...L },
    ],
  },
  {
    section: "community",
    photos: [{ id: "elders", ...L }],
  },
];

export const ALL_PHOTOS: Photo[] = PHOTO_SECTIONS.flatMap((s) => s.photos);

/** The hall page shows these; the rest are on /gallery. */
export const HALL_PREVIEW = ["hall-seating", "hall-floor", "room-twin", "lobby-lifts", "terrace", "entrance"];

/** The hall page's "Guest rooms" section shows these, in this order. */
export const ROOMS_PREVIEW = ["room-twin", "room-bed", "room-bath", "room-single", "room-washbasin", "corridor-rooms"];

export const photoSrc = (id: string) => `/photos/${id}.webp`;

export function photoById(id: string): Photo {
  const p = ALL_PHOTOS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown photo: ${id}`);
  return p;
}
