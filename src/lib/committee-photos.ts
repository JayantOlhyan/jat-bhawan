import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { CORE_COMMITTEE } from "./committee";
import type { CommitteePost } from "./data/types";

const EXTS = ["webp", "jpg", "jpeg", "png"] as const;

/**
 * The core committee with each photo found in public/committee/core-<rank>.<ext>.
 * Checked on the server (at build or request), so a missing photo never shows
 * as a broken image.
 */
export function coreCommitteeWithPhotos(): CommitteePost[] {
  const dir = path.join(process.cwd(), "public", "committee");
  return CORE_COMMITTEE.map((c) => {
    const ext = EXTS.find((e) => existsSync(path.join(dir, `${c.id}.${e}`)));
    return ext ? { ...c, photo: `/committee/${c.id}.${ext}` } : { ...c };
  });
}
