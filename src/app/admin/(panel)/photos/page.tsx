import type { Metadata } from "next";
import en from "../../../../../messages/en.json";
import hi from "../../../../../messages/hi.json";
import { PhotosAdmin } from "@/components/admin/PhotosAdmin";
import { PHOTO_SECTIONS } from "@/lib/photos";

export const metadata: Metadata = { title: "Photos" };

export default function Page() {
  const sections = PHOTO_SECTIONS.map(({ section }) => ({
    id: section,
    label: `${(en.Gallery.sections as Record<string, string>)[section] ?? section}`,
  }));
  return (
    <PhotosAdmin
      sections={sections}
      builtInCaptions={{ hi: hi.Gallery.photos as Record<string, string>, en: en.Gallery.photos as Record<string, string> }}
    />
  );
}
