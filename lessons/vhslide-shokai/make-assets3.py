#!/usr/bin/env python3
"""Crop the VHSlide 0.212 captures (materials/v3) into framed WebP assets (assets3/).

Crop boxes are in "normalized" units: the capture scaled to 1440px wide.
Each asset gets rounded corners and a soft shadow on a transparent ground,
so it sits on both the light pages and the dark cover.
meta.json records the crop and padding so make-deck.py can place callouts
on the slide in the same normalized units.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
SRC = HERE / "materials" / "v3"
OUT = HERE / "assets3"
OUT.mkdir(exist_ok=True)
PAD = 18          # shadow room around the picture (output px)
RADIUS = 14
MAXW = 1080

SPECS = {  # name: (source, (x0, y0, x1, y1) normalized)
    "map-kokugo": ("c-map-kokugo", (0, 64, 1440, 352)),
    "tejun": ("c-tejun", (0, 22, 1440, 560)),
    "plan": ("c-plan", (0, 22, 1440, 560)),
    "sheet-k": ("c-sheet-k", (0, 0, 1440, 900)),
    "sheet-b": ("c-sheet-b", (0, 0, 1440, 900)),
    "map-select": ("c-map-select", (0, 60, 1440, 520)),
    "stu-q1": ("c-stu-q1", (0, 0, 1440, 880)),
    "stu-order": ("c-stu-order", (0, 0, 1440, 880)),
    "stu-easy": ("c-stu-easy", (0, 0, 1440, 880)),
    "form": ("c-app-list", (20, 20, 1420, 470)),
    "app-stu": ("c-app-stu", (0, 0, 1440, 880)),
    "con-slides": ("c-con-slides", (0, 62, 1440, 900)),
    "con-agg": ("c-con-agg", (130, 62, 1440, 900)),
    "con-list": ("c-con-list", (130, 62, 1440, 900)),
    "con-think": ("c-con-think", (130, 62, 1440, 900)),
    "con-record": ("c-con-record", (130, 62, 1440, 900)),
    "con-status": ("c-con-status", (130, 62, 1440, 820)),
    "share": ("c-t-share", (0, 62, 1440, 900)),
    "as-console": ("c-as-console", (0, 62, 1440, 620)),
    "as-smap": ("c-as-smap", (0, 62, 900, 640)),
    "as-tmap": ("c-as-tmap", (0, 62, 760, 600)),
    "follow-t": ("c-t-follow", (0, 0, 1440, 880)),
    "follow-s": ("c-stu-follow", (0, 0, 1440, 900)),
    **{f"deck-k{i}": (f"deck-k{i}", (0, 0, 1440, 810)) for i in range(1, 7)},
}

meta = {}
total = 0
for name, (src, (x0, y0, x1, y1)) in SPECS.items():
    im = Image.open(SRC / f"{src}.jpg").convert("RGB")
    s = im.width / 1440
    crop = im.crop((round(x0 * s), round(y0 * s), round(x1 * s), min(im.height, round(y1 * s))))
    w = min(MAXW, crop.width)
    k = w / crop.width
    crop = crop.resize((w, round(crop.height * k)), Image.LANCZOS)
    W, H = crop.width + PAD * 2, crop.height + PAD * 2
    shadow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle((PAD, PAD + 4, PAD + crop.width, PAD + crop.height + 4), RADIUS, fill=80)
    shadow = shadow.filter(ImageFilter.GaussianBlur(9))
    canvas = Image.new("RGBA", (W, H), (20, 30, 50, 0))
    canvas.putalpha(shadow)
    mask = Image.new("L", crop.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, crop.width - 1, crop.height - 1), RADIUS, fill=255)
    canvas.paste(crop, (PAD, PAD), mask)
    ImageDraw.Draw(canvas).rounded_rectangle((PAD, PAD, PAD + crop.width - 1, PAD + crop.height - 1), RADIUS, outline=(214, 219, 228), width=2)
    out = OUT / f"{name}.webp"
    canvas.save(out, "WEBP", quality=74, method=6)
    total += out.stat().st_size
    # px per normalized unit in the output picture
    meta[name] = {"crop": [x0, y0, x1, y1], "k": crop.width / (x1 - x0), "pad": PAD, "size": [W, H]}

(OUT / "meta.json").write_text(json.dumps(meta, indent=1))
print(len(SPECS), "assets", total // 1024, "KB")
