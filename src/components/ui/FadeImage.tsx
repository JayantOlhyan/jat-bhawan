"use client";

import Image, { type ImageProps } from "next/image";

/**
 * next/image that fades in over whatever is behind it (the sand of a photo slot) when it
 * arrives after the page is up, instead of popping in (img[data-img-fade] in globals.css).
 * An image that is already loaded, or already partly painted, when the page hydrates is left
 * alone: nothing the reader can see is hidden. Hydration never waits on it either, since the
 * server HTML carries no fade.
 */
export function FadeImage({ alt, ...props }: ImageProps) {
  return (
    <Image
      {...props}
      alt={alt}
      ref={(img) => {
        if (!img || img.complete || img.naturalWidth > 0) return;
        img.dataset.imgFade = "";
        const done = () => {
          img.dataset.imgLoaded = "";
        };
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
        return () => {
          img.removeEventListener("load", done);
          img.removeEventListener("error", done);
        };
      }}
    />
  );
}
