import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/site/PageHeader";
import { PhotoGallery, type GalleryItem } from "@/components/site/PhotoGallery";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/meta";
import { PHOTO_SECTIONS, photoSrc } from "@/lib/photos";

export async function generateMetadata({ params }: PageProps<"/[locale]/gallery">) {
  const { locale } = await params;
  return pageMetadata(locale, "gallery", "/gallery");
}

/** Every photo of the Bhawan, grouped by part of the building; each group has its own lightbox. */
export default async function GalleryPage() {
  const t = await getTranslations("Gallery");
  const tc = await getTranslations("Common");
  const labels = { close: tc("close"), previous: tc("previous"), next: tc("next"), of: tc.raw("photoOf") as string };
  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} scene="hall" />
      <div className="container-site pt-(--space-md)">
        <p className="text-ink-soft">{t("intro")}</p>
        {PHOTO_SECTIONS.map(({ section, photos }) => {
          const items: GalleryItem[] = photos.map((p) => {
            const caption = t(`photos.${p.id}`);
            return { ...p, src: photoSrc(p.id), alt: caption, caption };
          });
          return <PhotoGallery key={section} id={`photos-${section}`} title={t(`sections.${section}`)} items={items} labels={labels} className="mt-(--space-2xl)" />;
        })}
        <p className="mt-(--space-2xl)">
          <Link href="/hall" className="btn btn-primary px-(--space-xl) text-lg">{t("bookCta")}</Link>
        </p>
      </div>
    </>
  );
}
