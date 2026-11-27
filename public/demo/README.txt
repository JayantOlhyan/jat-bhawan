Images for the page photo slots. Name a file after its slot, any of .jpg .jpeg .png .webp .avif:

  story          Home "idea" section (shown 4:3) + About page (shown 3:4)
  hall           Hall page main photo + the thumbnail in the home "hall" card

The hall page gallery and the /gallery page use the real photos in public/photos/
(listed in src/lib/photos.ts), not this folder.

story.webp and hall.webp are copies of public/photos/building-front-2.webp and hall-wide.webp.

Real photos vs samples
- <slot>.jpg (etc.) is the client's real photo.
- <slot>.sample.webp is a generated stand-in. The page labels it "नमूना चित्र / Sample image"
  and adds "(sample image)" to its alt text. Samples must be replaced before launch.
- A real <slot>.<ext> always wins over <slot>.sample.<ext>; delete the sample when the real one arrives.
- With neither, the slot shows a "photo here" placeholder.

No hand-resizing needed: next/image serves sized WebP. Rebuild after adding or removing files.
