#!/usr/bin/env python3
"""Compose the VHSlide intro video from narration, screen recordings and stills.

  python3 compose.py <clips dir> <stills dir> <out.mp4>

script.json      scenes: title / clip / image, each with narration lines
narration/*.wav  made by tts.py (Open JTalk, voice Mei)
<clips>/clip-*.webm + marks.json   screen recordings (start, end seconds)
<stills>/*.png|jpg                 still pictures for image scenes

Every scene becomes its own MP4 segment (navy frame, pillar tag, content,
subtitles, narration); the segments are then joined.
"""
import json, subprocess, sys, wave, shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
CLIPS, STILLS, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
WORK = HERE / "build"; WORK.mkdir(exist_ok=True)
W, H, FPS = 1920, 1080, 30
NAVY, NAVY2, ONDARK, ONDARK2, WHITE = "#101c33", "#1b2a48", "#c3cbdb", "#7d8aa5", "#ffffff"
PILLARS = {0: ("はじめに", "#5fd4c4"), 1: ("つくる", "#0e9f8e"), 2: ("書き込む", "#2f6fe4"), 3: ("集める・生かす", "#e8890c"),
           4: ("見せる・見せない", "#7c4dde"), 5: ("授業を動かす", "#e5533d"), 6: ("AIでつくる", "#d63f7a"), 7: ("はじめよう", "#64748b")}
NAVCOL = {k: v[1] for k, v in PILLARS.items()}
NAVCOL[0] = "#3a4a6c"
BOX = (200, 92, 1520, 855)          # content box x, y, w, h
SUBY = 968                          # subtitle centre line
LEAD, GAP, TAIL = 0.6, 0.45, 0.9
REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
font = lambda size, bold=False: ImageFont.truetype(BOLD if bold else REG, size, index=0)

SCRIPT = json.loads((HERE / "script.json").read_text())
DUR = json.loads((HERE / "narration" / "durations.json").read_text())
MARKS = json.loads((CLIPS / "marks.json").read_text())
STILL = {"vs": "r0_c1.png", "order": "c-stu-order.jpg", "hide": "r4_c2.png", "console": "c-con-slides.jpg",
         "gather": "r5_c2.png", "assign": "c-as-tmap.jpg", "easy": "r5_c4.png", "decks": "r6_c2.png", "start": "r7_c0.png",
         "select": "c-map-select.jpg", "status": "c-con-status.jpg"}
CROP = {"clip-agg": (40, 50, 960, 540)}   # x, y, w, h in the 1440x810 recording

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit("ffmpeg failed:\n" + r.stderr[-2000:])

def nav(d, p, y=40):
    for k in range(1, 8):
        d.rectangle((1580 + (k - 1) * 40, y, 1580 + (k - 1) * 40 + 30, y + 14), fill=NAVCOL[k] if k == p else "#2a3a5c")

def tag(d, p):
    name, col = PILLARS[p]
    label = name if p == 0 else f"{p:02d}  {name}"
    f = font(26, True)
    w = d.textlength(label, font=f) + 44
    d.rounded_rectangle((60, 26, 60 + w, 74), 24, fill=col)
    d.text((82, 50), label, font=f, fill=WHITE, anchor="lm")

def frame_png(p, path):
    im = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(im)
    tag(d, p); nav(d, p)
    x, y, w, h = BOX
    d.rounded_rectangle((x - 3, y - 3, x + w + 3, y + h + 3), 22, fill=NAVY2)
    im.save(path)

def corners_png(path):
    """Transparent overlay that rounds the content box corners."""
    x, y, w, h = BOX
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    m = Image.new("L", (W, H), 255)
    ImageDraw.Draw(m).rounded_rectangle((x, y, x + w - 1, y + h - 1), 18, fill=0)
    cover = Image.new("RGBA", (W, H), NAVY)
    im.paste(cover, (0, 0), m)
    ImageDraw.Draw(im).rounded_rectangle((x - 1, y - 1, x + w, y + h), 19, outline=(58, 74, 108, 255), width=2)
    # keep the tag and nav visible: clear the band above the box
    im.paste((0, 0, 0, 0), (0, 0, W, y - 4))
    im.save(path)

def sub_png(text, path, size=44):
    im = Image.new("RGBA", (W, 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = font(size, True)
    while d.textlength(text, font=f) > 1700:
        size -= 2; f = font(size, True)
    d.text((W // 2, 60), text, font=f, fill=WHITE, anchor="mm", stroke_width=0)
    im.save(path)

def title_png(sc, path):
    p = sc["pillar"]
    im = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(im)
    if sc["id"] == "op":
        d.text((160, 330), "VHSlide", font=font(150, True), fill=WHITE, anchor="ls")
        d.text((166, 440), "授業の時間ごとに、生徒の考えが集まるスライド", font=font(56, True), fill=ONDARK, anchor="ls")
        for k in range(1, 8):
            d.rectangle((166 + (k - 1) * 64, 520, 166 + (k - 1) * 64 + 50, 556), fill=NAVCOL[k])
        d.text((166, 620), "7つの柱で紹介します", font=font(30), fill=ONDARK2, anchor="ls")
    else:
        name, col = PILLARS[p]
        nav(d, p)
        d.text((160, 470), f"{p:02d}", font=font(260, True), fill=col, anchor="ls")
        d.rectangle((170, 520, 290, 556), fill=col)
        d.text((160, 690), name, font=font(110, True), fill=WHITE, anchor="ls")
    im.save(path)

def credits_png(path):
    im = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(im)
    d.text((W // 2, 430), "VHSlide", font=font(120, True), fill=WHITE, anchor="mm")
    d.text((W // 2, 540), "まずは、1時間分から。", font=font(52, True), fill=ONDARK, anchor="mm")
    d.text((W // 2, 900), "音声：Open JTalk（音響モデル「メイ」© 名古屋工業大学 / CC BY 3.0）", font=font(26), fill=ONDARK2, anchor="mm")
    im.save(path)

def scene_audio(sc, path):
    """Concatenate the scene's narration with silences; returns [(start, end, text)] and total length."""
    lines = sc["lines"]
    with wave.open(str(HERE / "narration" / f"{sc['id']}_0.wav")) as f:
        params = f.getparams()
    rate, width, ch = params.framerate, params.sampwidth, params.nchannels
    sil = lambda s: b"\0" * int(s * rate) * width * ch
    out, t, cues = bytearray(sil(LEAD)), LEAD, []
    for n, (disp, _) in enumerate(lines):
        with wave.open(str(HERE / "narration" / f"{sc['id']}_{n}.wav")) as f:
            out += f.readframes(f.getnframes())
        d = DUR[f"{sc['id']}_{n}"]
        cues.append((t, t + d + (GAP if n < len(lines) - 1 else TAIL * 0.7), disp))
        t += d
        g = GAP if n < len(lines) - 1 else TAIL
        out += sil(g); t += g
    with wave.open(str(path), "wb") as f:
        f.setparams(params); f.writeframes(bytes(out))
    return cues, t

def build_scene(i, sc):
    sid = sc["id"]
    aud = WORK / f"{i:02d}_{sid}.wav"
    cues, total = scene_audio(sc, aud)
    seg = WORK / f"{i:02d}_{sid}.mp4"
    subs = []
    for n, (a, b, text) in enumerate(cues):
        pth = WORK / f"{i:02d}_{sid}_sub{n}.png"
        sub_png(text.replace("（ブイエイチスライド）", ""), pth)
        subs.append((pth, a, b))
    inputs, filters = [], []
    if sc["kind"] == "title":
        bg = WORK / f"{i:02d}_{sid}_title.png"; title_png(sc, bg)
        inputs += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(bg)]
        filters.append("[0:v]format=yuv420p[v0]")
        last = "v0"
        subs = [] if sid != "op" else subs
    else:
        bg = WORK / f"frame_{sc['pillar']}.png"
        if not bg.exists():
            frame_png(sc["pillar"], bg)
        inputs += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(bg)]
        x, y, w, h = BOX
        if sc["kind"] == "clip":
            s, e = MARKS[sc["src"].replace("clip-", "")]
            L = e - s
            speed = min(1.6, max(1.0, L / total))
            crop = CROP.get(sc["src"])
            cf = f"crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]}," if crop else ""
            inputs += ["-ss", f"{s:.3f}", "-t", f"{min(L, total * speed):.3f}", "-i", str(CLIPS / f"{sc['src']}.webm")]
            filters.append(f"[1:v]{cf}setpts=PTS/{speed:.4f},fps={FPS},scale={w}:{h}:flags=lanczos,"
                           f"tpad=stop_mode=clone:stop_duration={total:.3f}[c]")
        else:
            src = STILLS / STILL[sc["src"]]
            im = Image.open(src).convert("RGB")
            # fit into the box aspect (letterbox on navy), upscale for a smooth slow zoom
            k = min(w / im.width, h / im.height)
            fit = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
            canvas = Image.new("RGB", (w, h), "#f4f5f7" if sc["src"] not in ("start",) else NAVY)
            canvas.paste(fit, ((w - fit.width) // 2, (h - fit.height) // 2))
            big = WORK / f"{i:02d}_{sid}_still.png"
            canvas.resize((w * 2, h * 2), Image.LANCZOS).save(big)
            frames = int(total * FPS) + 2
            inputs += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(big)]
            filters.append(f"[1:v]zoompan=z='1+0.05*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={w}x{h}:fps={FPS},"
                           f"trim=duration={total:.3f}[c]")
        cor = WORK / "corners.png"
        if not cor.exists():
            corners_png(cor)
        inputs += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(cor)]
        filters.append(f"[0:v][c]overlay={x}:{y}:shortest=1[b0]")
        filters.append(f"[b0][2:v]overlay=0:0[b1]")
        last = "b1"
    base = len([a for a in inputs if a == "-i"])
    for n, (pth, a, b) in enumerate(subs):
        inputs += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(pth)]
        yy = SUBY - 60 if sc["kind"] != "title" else 820
        filters.append(f"[{last}][{base + n}:v]overlay=0:{yy}:enable='between(t,{a:.2f},{b:.2f})'[s{n}]")
        last = f"s{n}"
    filters.append(f"[{last}]fade=t=in:st=0:d=0.3:color={NAVY},fade=t=out:st={total - 0.3:.3f}:d=0.3:color={NAVY},format=yuv420p[vout]")
    inputs += ["-i", str(aud)]
    ai = len([a for a in inputs if a == "-i"]) - 1
    run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(filters),
         "-map", "[vout]", "-map", f"{ai}:a", "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-r", str(FPS),
         "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "1", "-t", f"{total:.3f}", str(seg)])
    return seg, total

def build_credits(i):
    png = WORK / "credits.png"; credits_png(png)
    seg = WORK / f"{i:02d}_credits.mp4"
    run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", "5", "-i", str(png),
         "-f", "lavfi", "-t", "5", "-i", "anullsrc=r=48000:cl=mono",
         "-vf", f"fade=t=in:st=0:d=0.4:color={NAVY},fade=t=out:st=4.2:d=0.8:color=black,format=yuv420p",
         "-c:v", "libx264", "-crf", "23", "-r", str(FPS), "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "1", "-shortest", str(seg)])
    return seg, 5.0

segs, t = [], 0.0
chapters = []
only = sys.argv[4:]  # optional scene ids to rebuild
for i, sc in enumerate(SCRIPT):
    seg = WORK / f"{i:02d}_{sc['id']}.mp4"
    if only and sc["id"] not in only and seg.exists():
        d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(seg)],
                                 capture_output=True, text=True).stdout)
    else:
        seg, d = build_scene(i, sc)
        print(f"{sc['id']:8s} {d:5.1f}s", flush=True)
    if sc["kind"] == "title" or sc["id"] == "vs":
        chapters.append((t, PILLARS[sc["pillar"]][0] if sc["id"] != "op" else "オープニング"))
    segs.append(seg); t += d
seg, d = build_credits(len(SCRIPT)); segs.append(seg); t += d
(WORK / "list.txt").write_text("".join(f"file '{s.resolve()}'\n" for s in segs))
joined = WORK / "joined.mp4"
run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(WORK / "list.txt"), "-c", "copy", str(joined)])
# even out the loudness of the synthetic voice (about -16 LUFS, like spoken web video)
run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(joined), "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
     "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-movflags", "+faststart", str(OUT)])
print(OUT, f"{t:.1f}s", OUT.stat().st_size // 1024 // 1024, "MB")
print("\n".join(f"{int(a // 60)}:{int(a % 60):02d} {n}" for a, n in chapters))
