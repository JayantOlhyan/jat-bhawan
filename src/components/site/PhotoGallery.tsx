"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { BrassRule } from "@/components/site/BrassRule";
import { Modal } from "@/components/ui/Modal";

export type GalleryItem = { id: string; src: string; width: number; height: number; alt: string; caption: string; focus?: string };

/**
 * A grid of photo thumbnails. Each is a button that opens the photo whole (not
 * cropped) in the shared Modal (native <dialog>: focus trap, Esc, focus back to
 * the thumbnail on close), with previous / next buttons and ← → keys. A very
 * wide photo (a panorama) spans the full row at its own shape. The list rises
 * in via SiteMotion ([data-rise]).
 */
export function PhotoGallery({
  id,
  title,
  items,
  labels,
  headingLevel = 2,
  className = "",
  children,
}: {
  /** Unique on the page: names the heading for aria-labelledby. */
  id: string;
  title: string;
  items: GalleryItem[];
  labels: { close: string; previous: string; next: string; of: string };
  headingLevel?: 2 | 3;
  className?: string;
  /** Shown under the grid (e.g. a "see all photos" link). */
  children?: React.ReactNode;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const n = items.length;
  const step = useCallback((d: number) => setIndex((i) => (i === null ? i : (i + d + n) % n)), [n]);
  const isOpen = index !== null;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, step]);
  if (!n) return null;
  const open = index === null ? null : items[index];
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={id} className={`mt-(--space-xl) ${className}`}>
      <H id={id}>{title}</H>
      <BrassRule align="start" className="mt-(--space-sm)" />
      <ul data-rise="24" className="mt-(--space-md) grid grid-cols-2 gap-(--space-sm) lg:grid-cols-3">
        {items.map((item, i) => {
          const wide = item.width / item.height > 3;
          return (
            <li key={item.id} className={wide ? "col-span-full" : ""}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-haspopup="dialog"
                className={`photo-slot group block w-full cursor-zoom-in shadow-(--shadow-raised) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-maroon ${wide ? "aspect-[5/1]" : "aspect-[4/3]"}`}
              >
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  sizes={wide ? "(min-width: 1320px) 1240px, 100vw" : "(min-width: 1320px) 400px, (min-width: 1024px) 30vw, 50vw"}
                  className="object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.03]"
                  style={item.focus ? { objectPosition: item.focus } : undefined}
                />
              </button>
            </li>
          );
        })}
      </ul>
      {children}
      <Modal open={open !== null} title={title} onClose={() => setIndex(null)} wide closeLabel={labels.close}>
        {open && index !== null && (
          <figure>
            <div className="flex justify-center rounded-(--radius-card) bg-sand">
              <Image
                key={open.id}
                src={open.src}
                alt={open.alt}
                width={open.width}
                height={open.height}
                sizes="(min-width: 768px) 42rem, 100vw"
                className="h-auto max-h-[min(62dvh,calc(90dvh-13rem))] w-auto max-w-full rounded-(--radius-card) object-contain"
              />
            </div>
            <figcaption className="mt-(--space-sm) text-ink-soft">{open.caption}</figcaption>
            {n > 1 && (
              <div className="mt-(--space-sm) flex items-center justify-between gap-(--space-sm)">
                <button type="button" className="btn btn-outline min-h-11 px-(--space-md)" onClick={() => step(-1)}>
                  <span aria-hidden="true">←</span> {labels.previous}
                </button>
                <span className="text-sm text-muted" aria-live="polite">{labels.of.replace("{n}", String(index + 1)).replace("{count}", String(n))}</span>
                <button type="button" className="btn btn-outline min-h-11 px-(--space-md)" onClick={() => step(1)}>
                  {labels.next} <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </figure>
        )}
      </Modal>
    </section>
  );
}
