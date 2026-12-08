# Jat Samaj emblem

The Trust's official mark (confirmed by the client, 8 Dec 2026). It replaces the earlier
placeholder (a maroon disc with ज) and the concept logos in `design/instagram/logos/`.

| File | Use |
| --- | --- |
| `source-upload-2026-12-08.png` | The artwork as received (note-app export, 1000 × 962). |
| `../../public/brand/jat-samaj-emblem.svg` | Default: black, transparent background. |
| `../../public/brand/jat-samaj-emblem-maroon.svg` | Same in site maroon `#7A1F1F`. |
| `../../public/brand/jat-samaj-emblem-ivory.svg` | Same in ivory `#F7F1E6`, for the maroon footer. |
| `jat-samaj-emblem-solid.svg` | Black with the inside filled white, so it reads on dark backgrounds (source of the favicons). |
| `*-1024.png` | Raster copies for print/social use. |

The small "8" and the dashed lines under the arms are kept as drawn, on the client's instruction.

## How it was made

1. `clean.py` (OpenCV): 4× bicubic upscale, light blur, threshold at 50%, tight square crop.
2. `potrace -s --turdsize 20 --alphamax 1.0 --opttolerance 0.2 --unit 10 --flat` → SVG.
   Rendered back at the same size, the trace differs from the bitmap only along edges (under one source pixel).
3. Icons rendered from the SVG with resvg: `src/app/favicon.ico` (16/32/48), `src/app/icon.png` (32),
   `src/app/apple-icon.png` and `public/icons/icon-180.png` (ivory background), `public/icons/icon-192/512.png`
   (transparent), `public/icons/icon-maskable-512.png` (ivory, emblem inside the 80% safe zone).
4. `public/brand/og.png`: `npm run og` (the emblem is on `/og-template`).

At 16 px the emblem is only a gear with a cross inside; the text is unreadable at that size, as with any detailed seal.
