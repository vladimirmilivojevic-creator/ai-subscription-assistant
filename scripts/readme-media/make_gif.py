"""Builds docs/demo.gif from the frames that capture.mjs saved.

960 px wide, one shared 128-colour palette, per-frame durations from frames.json.
Requires Pillow: pip install pillow
"""

import json
from pathlib import Path

from PIL import Image

FRAMES = Path("scripts/readme-media/.frames")
OUT = Path("docs/demo.gif")
WIDTH = 960
COLORS = 128

frames = json.loads((FRAMES / "frames.json").read_text())
images = []
for item in frames:
    img = Image.open(FRAMES / item["file"]).convert("RGB")
    height = round(img.height * WIDTH / img.width)
    images.append(img.resize((WIDTH, height), Image.LANCZOS))

# One palette for every frame keeps colours stable between frames and the file small.
# It is built from a strip of all frames, so chart colours on later frames are in it.
thumbs = [img.resize((WIDTH // 4, img.height // 4)) for img in images]
strip = Image.new("RGB", (WIDTH // 4, sum(t.height for t in thumbs)))
y = 0
for thumb in thumbs:
    strip.paste(thumb, (0, y))
    y += thumb.height
palette = strip.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT)
quantized = [img.quantize(palette=palette, dither=Image.Dither.NONE) for img in images]

quantized[0].save(
    OUT,
    save_all=True,
    append_images=quantized[1:],
    duration=[item["ms"] for item in frames],
    loop=0,
    optimize=True,
)
print(f"{OUT}: {len(frames)} frames, {OUT.stat().st_size / 1024:.0f} KB")
