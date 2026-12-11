"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrassRule } from "@/components/site/BrassRule";
import { FadeImage } from "@/components/ui/FadeImage";
import { Modal } from "@/components/ui/Modal";
import { gsap, useGSAP } from "@/lib/gsap";
import { DUR, EASE, MQ } from "@/lib/motion";
import { nameFor, onScreen, settleImage, viewTransition } from "@/lib/view-transition";

/** The view-transition name the open photo shares with its thumbnail. */
const PHOTO = "gallery-photo";

export type GalleryItem = { id: string; src: string; width: number; height: number; alt: string; caption: string; focus?: string };

/**
 * A grid of photo thumbnails. Each is a button that opens the photo whole (not
 * cropped) in the shared Modal (native <dialog>: focus trap, Esc, focus back to
 * the thumbnail on close), with previous / next buttons and ← → keys. A very
 * wide photo (a panorama) spans the full row at its own shape. The list rises
 * in via SiteMotion ([data-rise]). The photo grows out of its thumbnail and
 * shrinks back into it (a view transition); the next photo slides in from the
 * right, the previous one from the left.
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
  // dir: +1 after "next", -1 after "previous", 0 when the viewer opens.
  const [view, setView] = useState<{ index: number; dir: number } | null>(null);
  const index = view?.index ?? null;
  const n = items.length;
  const step = useCallback((d: number) => setView((v) => (v === null ? v : { index: (v.index + d + n) % n, dir: d })), [n]);
  const isOpen = index !== null;
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const photo = useRef<HTMLImageElement>(null);

  const openAt = (i: number) => {
    const thumb = thumbs.current[i];
    nameFor(thumb, PHOTO);
    void viewTransition(
      () => {
        nameFor(thumb, null);
        setView({ index: i, dir: 0 });
      },
      () => settleImage(photo.current),
    );
  };
  const close = () => {
    const thumb = index === null ? null : thumbs.current[index];
    if (!onScreen(thumb)) return setView(null);
    void viewTransition(() => {
      setView(null);
      nameFor(thumb, PHOTO);
    }).then(() => nameFor(thumb, null));
  };

  // Previous / next: the new photo comes in from the side it lies on.
  useGSAP(
    () => {
      const el = photo.current;
      if (!view?.dir || !el) return;
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        gsap.fromTo(el, { x: 40 * view.dir, opacity: 0 }, { x: 0, opacity: 1, duration: DUR.slide, ease: EASE.enter, overwrite: true, clearProps: "transform,opacity" });
      });
      return () => mm.revert();
    },
    { dependencies: [view] },
  );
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
      <ul data-rise className="mt-(--space-md) grid grid-cols-2 gap-(--space-sm) lg:grid-cols-3">
        {items.map((item, i) => {
          const wide = item.width / item.height > 3;
          return (
            <li key={item.id} className={wide ? "col-span-full" : ""}>
              <button
                ref={(el) => {
                  thumbs.current[i] = el;
                }}
                type="button"
                onClick={() => openAt(i)}
                aria-haspopup="dialog"
                className={`photo-slot press group block w-full cursor-zoom-in shadow-(--shadow-raised) [--press-scale:0.98] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-maroon ${wide ? "aspect-[5/1]" : "aspect-[4/3]"}`}
              >
                <FadeImage
                  src={item.src}
                  alt={item.alt}
                  fill
                  sizes={wide ? "(min-width: 1320px) 1240px, 100vw" : "(min-width: 1320px) 400px, (min-width: 1024px) 30vw, 50vw"}
                  className="object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-[1.03] group-focus-visible:scale-[1.03]"
                  style={item.focus ? { objectPosition: item.focus } : undefined}
                />
              </button>
            </li>
          );
        })}
      </ul>
      {children}
      <Modal open={open !== null} title={title} onClose={close} wide closeLabel={labels.close} animated={false}>
        {open && index !== null && (
          <figure>
            <div className="flex justify-center overflow-hidden rounded-(--radius-card) bg-sand">
              <Image
                key={open.id}
                ref={photo}
                src={open.src}
                alt={open.alt}
                width={open.width}
                height={open.height}
                sizes="(min-width: 768px) 42rem, 100vw"
                className="h-auto max-h-[min(62dvh,calc(90dvh-13rem))] w-auto max-w-full rounded-(--radius-card) object-contain"
                style={{ viewTransitionName: PHOTO }}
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
