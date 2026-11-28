import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/site/PageHeader";
import { SectionSchema } from "@/components/site/SectionSchema";
import { PhotoGallery, type GalleryItem } from "@/components/site/PhotoGallery";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/meta";
import { getServerRepos } from "@/lib/data/server";
import { PHOTO_SECTIONS } from "@/lib/photos";

export async function generateMetadata({ params }: PageProps<"/[locale]/gallery">) {
  const { locale } = await params;
  return pageMetadata(locale, "gallery", "/gallery");
}

/** Every photo of the Bhawan, grouped by part of the building; each group has its own lightbox. */
export default async function GalleryPage() {
  const t = await getTranslations("Gallery");
  const tc = await getTranslations("Common");
  const labels = { close: tc("close"), previous: tc("previous"), next: tc("next"), of: tc.raw("photoOf") as string };
  // Photos and their order come from Admin → Photos; sections keep the built-in order.
  const photos = await getServerRepos().photos.listPublic();
  const order = PHOTO_SECTIONS.map((s) => s.section as string);
  const sections = [...new Set(photos.map((p) => p.section))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  return (
    <>
      <SectionSchema section="gallery" />
      <PageHeader title={t("title")} lead={t("lead")} scene="hall" />
      <div className="container-site pt-(--space-md)">
        <p className="text-ink-soft">{t("intro")}</p>
        {sections.map((section) => {
          const items: GalleryItem[] = photos.filter((p) => p.section === section).map((p) => {
            const caption = t.has(`photos.${p.id}`) ? t(`photos.${p.id}`) : "";
            return { id: p.id, src: p.src, width: p.width, height: p.height, focus: p.focus, alt: caption, caption };
          });
          return <PhotoGallery key={section} id={`photos-${section}`} title={t.has(`sections.${section}`) ? t(`sections.${section}`) : section} items={items} labels={labels} className="mt-(--space-2xl)" />;
        })}
        <p className="mt-(--space-2xl)">
          <Link href="/hall" className="btn btn-primary px-(--space-xl) text-lg">{t("bookCta")}</Link>
        </p>
      </div>
    </>
  );
}
