"""Prepare the generated Artlist season frames for the dot-matrix loader.

Inputs (2752x1536 PNG, same composition, swing removed):
  summer-noswing.png, autumn.png, earlywinter.png, winter.png, spring.png
Outputs in site/hero/loader/:
  <season>.webp   768x429 colour frames
  mask.png        384x214, R = water (ripples), G = willow fronds (sway)
Swing geometry measured on summer-b.png (with swing), normalised to the frame:
  left rope x .4363 pivot y .110, right rope x .519 pivot y .095, seat centre (.4775, .735),
  seat half-width .053, seat thickness .023.
Run:  python authoring/loader-gen/prepare.py
"""

from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "site" / "hero" / "loader"
OUT.mkdir(parents=True, exist_ok=True)
SIZE = (768, 429)
FRAMES = {
    "summer": "summer-noswing.png",
    "autumn": "autumn.png",
    "earlywinter": "earlywinter.png",
    "winter": "winter.png",
    "spring": "spring.png",
    "lateautumn": "lateautumn.png",
    "latewinter": "latewinter.png",
}

for name, src in FRAMES.items():
    im = Image.open(HERE / src).convert("RGB").resize(SIZE, Image.LANCZOS)
    im.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)
    print(name, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")

a = np.asarray(
    Image.open(HERE / "summer-noswing.png").convert("RGB").resize(SIZE, Image.LANCZOS)
).astype(np.int16)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
h, w = r.shape
yy, xx = np.mgrid[0:h, 0:w]
v, u = yy / h, xx / w
trunk = (u > 0.76) & (v > 0.3)
fronds = (g > b + 40) & (g > 130) & (r > 100) & (v < 0.8) & ~trunk
water = (v > 0.575) & (v < 0.82) & (b >= r - 5) & (b > 120) & ~fronds & ~trunk


def soften(m):
    img = Image.fromarray((m * 255).astype(np.uint8))
    return np.asarray(img.resize((w // 2, h // 2), Image.BILINEAR).resize((w, h), Image.BILINEAR))


mask = np.zeros((h, w, 3), np.uint8)
mask[..., 0] = soften(water)
mask[..., 1] = soften(fronds)
Image.fromarray(mask).resize((w // 2, h // 2), Image.BILINEAR).save(OUT / "mask.png", optimize=True)
print(
    "mask",
    (OUT / "mask.png").stat().st_size // 1024,
    "KB",
    "water",
    water.mean().round(3),
    "fronds",
    fronds.mean().round(3),
)
