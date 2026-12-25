"""Builds the Supporter and Donor medals: the plain discs from the approved tier
artwork (docs/design/reference/tiers.png) with the site's own wheat and diya icons set in them.
Run from the repo root: python3 design/tiers/make.py (needs Pillow)."""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

SRC = Image.open("docs/design/reference/tiers.png").convert("RGB")
SS = 4  # the mask is drawn larger, then reduced, for a smooth edge


def disc_box(x0: int, x1: int) -> tuple[int, int, int, int]:
    """The disc's bounds inside columns x0..x1: where the art differs clearly from the paper around it."""
    part = SRC.crop((x0, 0, x1, SRC.height))
    paper = Image.new("RGB", part.size, SRC.getpixel((x0 + 2, 40)))
    diff = ImageChops.difference(part, paper)
    # Strongest channel, so the soft shadow under the disc stays below the threshold.
    strong = ImageChops.lighter(ImageChops.lighter(*diff.split()[:2]), diff.split()[2]).point(lambda v: 255 if v > 70 else 0)
    l, t, r, b = strong.filter(ImageFilter.MedianFilter(5)).getbbox()
    return x0 + l, t, x0 + r, b


def medal(x0: int, x1: int, icon: str, height: int, dy: int, out: str) -> None:
    box = disc_box(x0, x1)
    print(out, box)
    # Same disc box as tiers 1-3: 380 x 390 at (10, 5) in a 400 x 400 image. Trim the blended edge.
    disc = SRC.crop((box[0] + 3, box[1] + 3, box[2] - 3, box[3] - 3)).resize((380, 390), Image.LANCZOS)
    mask = Image.new("L", (380 * SS, 390 * SS), 0)
    ImageDraw.Draw(mask).ellipse((2, 2, 380 * SS - 3, 390 * SS - 3), fill=255)
    img = Image.new("RGBA", (400, 400), (0, 0, 0, 0))
    img.paste(disc, (10, 5), mask.resize((380, 390), Image.LANCZOS))

    art = Image.open(f"public/brand/icons/{icon}.webp").convert("RGBA")
    art = art.crop(art.getbbox())
    art = art.resize((round(art.width * height / art.height), height), Image.LANCZOS)
    at = ((400 - art.width) // 2, (400 - height) // 2 + dy)
    # A soft contact shadow, so the ornament sits on the disc like the lotus on tier 3.
    shade = Image.new("RGBA", img.size, (0, 0, 0, 0))
    shade.paste((70, 45, 20, 90), (at[0] + 3, at[1] + 6), art.getchannel("A").point(lambda v: v * 90 // 255))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(5)))
    img.alpha_composite(art, at)
    img.save(out, quality=90, method=6)


medal(1290, 1705, "wheat", 236, 0, "public/brand/tiers/tier-4.webp")
medal(1708, 2140, "diya", 226, -6, "public/brand/tiers/tier-5.webp")
