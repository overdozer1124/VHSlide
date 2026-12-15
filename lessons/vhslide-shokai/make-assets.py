#!/usr/bin/env python3
"""Real VHSlide screen captures (materials/*.jpg) -> framed, annotated WebP images (assets/).

Coordinates are written on a 960-px-wide base (half of the 1920-px capture) and scaled
to the stored capture. Each asset: crop -> resize -> optional window chrome -> numbered
orange callouts -> soft shadow on the slide background colour.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).parent
MAT, OUT = HERE / "materials", HERE / "assets"
OUT.mkdir(exist_ok=True)
BG = (247, 246, 241)          # slide background
ACCENT = (224, 113, 44)       # callout orange
FONT = "/usr/share/fonts/truetype/fonts-japanese-gothic.ttf"


def font(size):
    for f in (FONT, "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def make(name, src, crop=None, callouts=(), width=1200, chrome=True, shadow=True, radius=14):
    im = Image.open(MAT / f"{src}.jpg").convert("RGB")
    k = im.width / 960
    if crop:
        im = im.crop(tuple(round(v * k) for v in crop))
        ox, oy = crop[0], crop[1]
    else:
        ox = oy = 0
    s = width / im.width
    im = im.resize((width, round(im.height * s)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    u = width / 1200  # stroke unit
    for c in callouts:
        x0, y0, x1, y1, label = c[:5]
        r = [(x0 - ox) * k * s, (y0 - oy) * k * s, (x1 - ox) * k * s, (y1 - oy) * k * s]
        d.rounded_rectangle(r, radius=10 * u, outline=ACCENT, width=round(5 * u))
        # number badge on the top-left corner (kept inside the image)
        R = 21 * u
        cx = min(max(r[0], R + 2), im.width - R - 2)
        cy = min(max(r[1], R + 2), im.height - R - 2)
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=ACCENT, outline=(255, 255, 255), width=round(3 * u))
        f = font(round(24 * u))
        tw = d.textlength(label, font=f)
        d.text((cx - tw / 2, cy - 14 * u), label, fill=(255, 255, 255), font=f)
    bar = round(30 * u) if chrome else 0
    W, H = im.width, im.height + bar
    win = Image.new("RGB", (W, H), (233, 235, 230))
    win.paste(im, (0, bar))
    if chrome:
        dw = ImageDraw.Draw(win)
        for i, col in enumerate([(214, 112, 96), (226, 182, 82), (120, 172, 120)]):
            x = round((18 + i * 20) * u)
            dw.ellipse([x, bar / 2 - 6 * u, x + 12 * u, bar / 2 + 6 * u], fill=col)
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, W - 1, H - 1], radius=round(radius * u), fill=255)
    pad = round(28 * u) if shadow else 0
    canvas = Image.new("RGB", (W + pad * 2, H + pad * 2), BG)
    if shadow:
        sh = Image.new("L", canvas.size, 0)
        ImageDraw.Draw(sh).rounded_rectangle([pad, pad + 8 * u, pad + W, pad + H + 8 * u], radius=round(radius * u), fill=70)
        sh = sh.filter(ImageFilter.GaussianBlur(14 * u))
        canvas.paste(Image.new("RGB", canvas.size, (40, 52, 46)), (0, 0), sh)
    canvas.paste(win, (pad, pad), mask)
    canvas.save(OUT / f"{name}.webp", quality=78, method=6)
    return canvas.size


SLIDE = (0, 30, 960, 570)   # presentation captures: the 16:9 slide inside the 16:10 window
SPECS = [
    # name, src, crop, callouts, width
    ("map-kokugo", "c-kokugo-map", (0, 75, 960, 455), [(10, 128, 76, 452, "1"), (78, 128, 952, 224, "2")], 1240),
    ("map-buton", "c-buton-map", (0, 75, 720, 545), [(74, 232, 320, 332, "1"), (10, 336, 76, 545, "2")], 1040),
    ("tejun", "c-buton-tejun", SLIDE, [(40, 158, 352, 380, "1"), (356, 158, 478, 380, "2"), (794, 44, 948, 82, "3")], 1000),
    ("plan", "c-buton-plan", SLIDE, [(160, 168, 930, 545, "4")], 1000),
    ("stu-q1", "c-stu-q1", SLIDE, [(36, 236, 840, 282, "1"), (40, 350, 400, 392, "2")], 1000),
    ("stu-order", "c-stu-order", SLIDE, [(540, 262, 914, 404, "3")], 1000),
    ("form-panel", "s1t-b", (0, 10, 960, 360), [(24, 80, 640, 116, "1")], 1100),
    ("ychart", "c-stu-ychart", (40, 50, 920, 560), [], 1000),
    ("think-zone", "c-t-think-zone", (150, 90, 960, 600), [(150, 132, 440, 160, "1"), (500, 186, 800, 580, "2")], 1000),
    ("app-stu", "c-app-stu", SLIDE, [(52, 160, 372, 540, "1"), (380, 160, 910, 540, "2")], 1000),
    ("app-list", "c-app-list", (0, 20, 960, 360), [(14, 130, 340, 172, "3")], 1000),
    ("agg", "e3-c-tab1", (150, 90, 760, 600), [(580, 186, 720, 342, "1")], 900),
    ("list", "e3-c-tab0", (140, 90, 960, 600), [(820, 146, 950, 184, "2")], 1000),
    ("record", "e3-c-tab2", (140, 90, 960, 600), [(170, 200, 860, 252, "3")], 1000),
    ("shared", "e3-c-slides", (150, 90, 960, 600), [(166, 160, 640, 245, "1"), (160, 255, 950, 600, "2")], 1100),
    ("hide-stu", "c-as-smap", (0, 72, 520, 560), [(8, 78, 510, 106, "1")], 860),
    ("hide-con", "c-as-console", (540, 40, 960, 140), [(780, 90, 958, 120, "2")], 900),
    ("think-anon", "c-t-think-one", (150, 100, 820, 560), [(150, 122, 420, 150, "3")], 900),
    ("console", "e3-c-slides", (0, 40, 960, 600), [(155, 50, 540, 80, "1"), (10, 90, 140, 600, "2"), (160, 255, 950, 600, "3")], 1240),
    ("follow-t", "c-t-follow", (0, 0, 960, 600), [(324, 8, 660, 48, "1")], 1000),
    ("follow-s", "c-stu-follow", (0, 0, 960, 600), [], 1000),
    ("assign-t", "c-as-tmap", (0, 70, 470, 600), [(74, 192, 444, 222, "1"), (74, 296, 444, 326, "1")], 820),
    ("assign-s", "c-as-smap", (0, 0, 520, 560), [(76, 150, 462, 470, "2")], 820),
]
SPECS += [
    ("sheet-k", "c-sheet-k", (0, 0, 960, 600), [(96, 2, 200, 24, "2"), (18, 574, 544, 600, "1")], 1100),
    ("sheet-b", "c-sheet-b", (0, 0, 960, 600), [(118, 574, 216, 600, "3")], 1100),
]
for i in range(1, 7):
    SPECS.append((f"deck-k{i}", f"deck-k{i}", None, [], 560))

if __name__ == "__main__":
    for name, src, crop, cal, w in SPECS:
        size = make(name, src, crop, cal, w, chrome=not name.startswith("deck-"), shadow=True)
        print(name, size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")
