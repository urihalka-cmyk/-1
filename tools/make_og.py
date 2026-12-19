# -*- coding: utf-8 -*-
"""Generate the 1200x630 social share image (assets/img/og-cover.png)."""
import pathlib
from PIL import Image, ImageDraw, ImageFont

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "img" / "og-cover.png"
W, H = 1200, 630

FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, c1, c2):
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x / w) * 0.65 + (y / h) * 0.35
            px[x, y] = lerp(c1, c2, t)
    return img


img = gradient((W, H), (7, 34, 61), (13, 122, 115))
d = ImageDraw.Draw(img, "RGBA")

# subtle grid
for x in range(0, W, 44):
    d.line([(x, 0), (x, H)], fill=(255, 255, 255, 16), width=1)
for y in range(0, H, 44):
    d.line([(0, y), (W, y)], fill=(255, 255, 255, 16), width=1)

# glow blobs
d.ellipse([760, -220, 1420, 380], fill=(45, 212, 191, 34))
d.ellipse([-220, 380, 420, 860], fill=(251, 191, 36, 26))

# logo mark (stacked containers + hull)
d.rounded_rectangle([64, 58, 134, 128], radius=18, fill=(13, 148, 136, 255))
d.rounded_rectangle([76, 78, 96, 92], radius=4, fill=(251, 191, 36, 255))
d.rounded_rectangle([99, 78, 122, 92], radius=4, fill=(127, 240, 221, 255))
d.rounded_rectangle([81, 95, 110, 109], radius=4, fill=(255, 255, 255, 240))
d.polygon([(70, 113), (128, 113), (121, 122), (77, 122)], fill=(255, 255, 255, 225))

f_brand = ImageFont.truetype(FONT_BOLD, 46)
f_h1 = ImageFont.truetype(FONT_BOLD, 78)
f_sub = ImageFont.truetype(FONT_REG, 34)
f_chip = ImageFont.truetype(FONT_BOLD, 26)
f_url = ImageFont.truetype(FONT_REG, 27)

d.text((150, 72), "VietTradeCalc", font=f_brand, fill=(255, 255, 255, 255))

# headline
d.text((64, 186), "Vietnam Import Duty,", font=f_h1, fill=(255, 255, 255, 255))
d.text((64, 272), "VAT, FCT & Container", font=f_h1, fill=(127, 240, 221, 255))
d.text((64, 358), "Calculators — 2026", font=f_h1, fill=(255, 255, 255, 255))

d.text((66, 462), "Free · instant · English / 한국어 / Tiếng Việt", font=f_sub, fill=(214, 234, 240, 255))

chips = [("Duty & VAT", 64), ("FCT", 292), ("CBM & Container", 424)]
for label, x in chips:
    tw = d.textlength(label, font=f_chip)
    d.rounded_rectangle([x, 528, x + tw + 40, 582], radius=27, fill=(255, 255, 255, 26), outline=(255, 255, 255, 80), width=2)
    d.text((x + 20, 539), label, font=f_chip, fill=(255, 255, 255, 255))

url = "urihalka-cmyk.github.io/viettradecalc"
tw = d.textlength(url, font=f_url)
d.text((W - tw - 64, 540), url, font=f_url, fill=(190, 222, 232, 255))

OUT.parent.mkdir(parents=True, exist_ok=True)
img.save(OUT, "PNG", optimize=True)
print("wrote", OUT, img.size)
