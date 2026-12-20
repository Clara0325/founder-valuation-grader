#!/usr/bin/env python3
"""Generate the 1200x630 Open Graph image for ValuLens."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

W, H = 1200, 630
BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"

def font(path, size):
    return ImageFont.truetype(path, size)

# ---- background gradient ----
img = Image.new("RGB", (W, H), (8, 18, 33))
px = img.load()
for y in range(H):
    for x in range(W):
        t = (x / W * 0.45 + y / H * 0.55)
        r = int(8 + (16 - 8) * t)
        g = int(18 + (38 - 18) * t)
        b = int(33 + (74 - 33) * t)
        px[x, y] = (r, g, b)

# ---- glow overlays ----
def add_glow(cx, cy, rx, ry, color, blur=110, alpha=150):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=color + (alpha,))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")

img = add_glow(1080, -60, 360, 320, (37, 99, 235), blur=120, alpha=170)
img = add_glow(-60, 640, 360, 300, (16, 185, 129), blur=130, alpha=110)

# ---- subtle grid ----
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(grid)
for gx in range(0, W, 56):
    gd.line([(gx, 0), (gx, H)], fill=(255, 255, 255, 10), width=1)
for gy in range(0, H, 56):
    gd.line([(0, gy), (W, gy)], fill=(255, 255, 255, 10), width=1)
img = Image.alpha_composite(img.convert("RGBA"), grid).convert("RGB")

d = ImageDraw.Draw(img, "RGBA")

# ---- brand mark ----
bx, by, bs = 72, 52, 56
d.rounded_rectangle((bx, by, bx + bs, by + bs), radius=14, fill=(20, 37, 68, 255), outline=(40, 66, 110, 255), width=2)
ring_box = (bx + 11, by + 11, bx + bs - 11, by + bs - 11)
d.arc(ring_box, start=-90, end=250, fill=(16, 185, 129, 255), width=5)
d.line([(bx + 18, by + 35), (bx + 25, by + 27), (bx + 31, by + 32), (bx + 39, by + 21)], fill=(255, 255, 255, 255), width=4, joint="curve")

d.text((bx + bs + 18, by + 8), "ValuLens", font=font(BOLD, 40), fill=(255, 255, 255, 255))

# ---- badge ----
badge_text = "USCPA  ·  M&A ADVISOR  ·  100+ DEALS ADVISED"
bf = font(BOLD, 17)
bw = int(d.textlength(badge_text, font=bf)) + 40
d.rounded_rectangle((72, 150, 72 + bw, 186), radius=18, fill=(16, 185, 129, 34), outline=(16, 185, 129, 130), width=2)
d.text((92, 159), badge_text, font=bf, fill=(143, 243, 207, 255))

# ---- headline ----
h1 = font(BOLD, 64)
d.text((72, 214), "Investor-Grade Valuation", font=h1, fill=(255, 255, 255, 255))
x2 = 72
d.text((x2, 288), "& Pitch Deck ", font=h1, fill=(255, 255, 255, 255))
w_prefix = d.textlength("& Pitch Deck ", font=h1)
d.text((x2 + w_prefix, 288), "Grader", font=h1, fill=(16, 185, 129, 255))
# emerald underline under Grader
w_grader = d.textlength("Grader", font=h1)
d.rounded_rectangle((x2 + w_prefix, 356, x2 + w_prefix + w_grader, 362), radius=3, fill=(16, 185, 129, 255))

# ---- subline ----
sub = font(REG, 25)
d.text((72, 386), "Pre-money valuation range, Investor Readiness Score and the red flags", font=sub, fill=(255, 255, 255, 200))
d.text((72, 420), "investors will spot — free, private, in about 30 seconds.", font=sub, fill=(255, 255, 255, 200))

# ---- stat cards ----
cards = [
    ("$2.4M–$4.7M", "Estimated valuation range"),
    ("72 / 100", "Investor Readiness Score"),
    ("Top 3", "Investor red flags"),
]
cw, ch, gap, cy = 336, 86, 16, 486
for idx, (val, label) in enumerate(cards):
    cx = 72 + idx * (cw + gap)
    d.rounded_rectangle((cx, cy, cx + cw, cy + ch), radius=16, fill=(255, 255, 255, 16), outline=(255, 255, 255, 40), width=1)
    d.text((cx + 22, cy + 13), val, font=font(BOLD, 29), fill=(255, 255, 255, 255) if idx != 0 else (143, 243, 207, 255))
    d.text((cx + 22, cy + 52), label, font=font(REG, 17), fill=(255, 255, 255, 170))

# ---- footer line ----
d.text((72, 592), "founder-valuation-grader.vercel.app", font=font(REG, 16), fill=(255, 255, 255, 140))
right = "Built by Clara Jeong, USCPA — Starion Partners"
rw = d.textlength(right, font=font(REG, 16))
d.text((W - 72 - rw, 592), right, font=font(REG, 16), fill=(255, 255, 255, 140))

img.save("repos/founder-valuation-grader/og-image.png", "PNG", optimize=True)
print("saved", img.size)
