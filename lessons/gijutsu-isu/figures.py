#!/usr/bin/env python3
"""椅子作り（技術の見方・考え方を育てる椅子）の図を、説明書の寸法どおりに描き直す → src/*.svg

寸法線はかならず両端に引出線を付ける。組み立ての図は、部品を直方体で表した等角図（新しく付ける部品を色で強調）。"""
import math
import os

F = 'font-family="IPAPGothic, IPAGothic, sans-serif"'
INK = "#3a2e22"; SUB = "#7a6a58"; WOOD = "#efdcb4"; WOODL = "#8a6a3a"; RED = "#c0302e"; BLUE = "#2f5f8a"; YEL = "#e0a800"; GRN = "#4f7f3a"
os.makedirs("src", exist_ok=True)


def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" {F}>\n<rect width="{w}" height="{h}" fill="#ffffff"/>\n{body}</svg>\n'


def t(x, y, s, fs=20, col=INK, anchor="middle", bold=True, rot=None):
    tr = f' transform="rotate({rot} {x} {y})"' if rot is not None else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{fs}" fill="{col}" text-anchor="{anchor}"{" font-weight=\"700\"" if bold else ""}{tr}>{s}</text>'


def line(x1, y1, x2, y2, col=INK, w=2, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{col}" stroke-width="{w}"{d}/>'


def arrow_head(x, y, ang, col, size=11):
    a1, a2 = ang + 0.38, ang - 0.38
    return f'<path d="M{x:.1f} {y:.1f} L{x + size * math.cos(a1):.1f} {y + size * math.sin(a1):.1f} L{x + size * math.cos(a2):.1f} {y + size * math.sin(a2):.1f} Z" fill="{col}"/>'


def hdim(x1, x2, y, label, col=INK, ext_from=None, fs=18):
    """Horizontal dimension at height y. ext_from=(y_a, y_b): extension lines are drawn from those y's to y (both ends)."""
    b = ""
    if ext_from:
        ya, yb = ext_from
        b += line(x1, ya, x1, y + 8, SUB, 1.4) + line(x2, yb, x2, y + 8, SUB, 1.4)
    b += line(x1, y, x2, y, col, 1.8) + arrow_head(x1, y, 0, col) + arrow_head(x2, y, math.pi, col)
    b += t((x1 + x2) / 2, y - 6, label, fs, col)
    return b


def vdim(x, y1, y2, label, col=INK, ext_from=None, fs=18, side=-1):
    b = ""
    if ext_from:
        xa, xb = ext_from
        b += line(xa, y1, x - 8 * side, y1, SUB, 1.4) + line(xb, y2, x - 8 * side, y2, SUB, 1.4)
    b += line(x, y1, x, y2, col, 1.8) + arrow_head(x, y1, math.pi / 2, col) + arrow_head(x, y2, -math.pi / 2, col)
    b += t(x + side * 8, (y1 + y2) / 2, label, fs, col, rot=-90)
    return b


def board(x, y, w, h, fill=WOOD):
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{fill}" stroke="{WOODL}" stroke-width="2.5"/>'


def sq(x, y, s):
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{s:.1f}" height="{s:.1f}" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'


def ref_face(x, y1, y2):
    return line(x, y1 - 4, x, y2 + 4, YEL, 6)


# ------------------------------------------------------------------ 部品（p.2）
def parts():
    k = 1.0
    b = ""
    # ① 脚材A 900
    k = 0.95; x0 = 40; y = 60; L = 900 * k; H = 60 * k
    b += t(x0, y - 14, "①脚材A　20×60×900（イエローポプラ）", 20, INK, "start")
    b += board(x0, y, L, H) + sq(x0 + 20 * k, y + 20 * k, 20 * k) + sq(x0 + L - 40 * k, y + 20 * k, 20 * k)
    b += t(x0 + L - 10, y + H + 22, "角ほぞ穴", 16, SUB, "end", False)
    # ② 脚材B 540
    y = 190; L = 540 * k
    b += t(x0, y - 14, "②脚材B　20×60×540（イエローポプラ）", 20, INK, "start")
    b += board(x0, y, L, H) + sq(x0 + (540 - 130) * k, y + 20 * k, 20 * k)
    # ③ ヌキA 220 (tenons at both ends, notch in the middle from the top)
    k2 = 1.5; y = 330; x0 = 40
    pts = [(0, 20), (20, 20), (20, 0), (99.8, 0), (99.8, 30), (120.2, 30), (120.2, 0), (200, 0), (200, 20), (220, 20), (220, 40), (200, 40), (200, 60), (20, 60), (20, 40), (0, 40)]
    b += t(x0, y - 14, "③ヌキA　20×60×220", 20, INK, "start")
    b += f'<path d="M{" L".join(f"{x0 + px * k2:.1f} {y + py * k2:.1f}" for px, py in pts)} Z" fill="{WOOD}" stroke="{WOODL}" stroke-width="2.5"/>'
    # ④ ヌキB 220 (tenon at the left end, notch from the bottom near the right end)
    y = 470
    pts = [(0, 20), (20, 20), (20, 0), (220, 0), (220, 60), (200, 60), (200, 30), (179.6, 30), (179.6, 60), (20, 60), (20, 40), (0, 40)]
    b += t(x0, y - 14, "④ヌキB　20×60×220", 20, INK, "start")
    b += f'<path d="M{" L".join(f"{x0 + px * k2:.1f} {y + py * k2:.1f}" for px, py in pts)} Z" fill="{WOOD}" stroke="{WOODL}" stroke-width="2.5"/>'
    b += t(x0 + 10 * k2, y + 30 * k2 + 6, "", 14)
    b += t(x0 + 220 * k2 + 20, y + 30 * k2, "角ほぞ", 16, SUB, "start", False)
    # ⑤ 座板 220×220
    x5 = 560; y5 = 300; s = 1.15
    b += t(x5, y5 - 14, "⑤座板　20×220×220（パイン集成材）", 20, INK, "start")
    b += board(x5, y5, 220 * s, 220 * s, "#f5e6c6")
    for i in range(1, 6):
        b += line(x5, y5 + i * 42, x5 + 220 * s, y5 + i * 42 + 3, "#d8c094", 1.2)
    return svg(980, 580, b)


# ------------------------------------------------------------------ 人間工学（p.4 上）
def person(x, ybase, hpx, col="#2f3f6a"):
    s = hpx / 160
    hr = 9 * s
    b = f'<circle cx="{x}" cy="{ybase - 160 * s + hr}" r="{hr}" fill="{col}"/>'
    b += f'<path d="M{x - 15 * s} {ybase - 138 * s} h{30 * s} l{6 * s} {50 * s} h{-7 * s} l{-3 * s} {-36 * s} v{124 * s} h{-9 * s} v{-60 * s} h{-4 * s} v{60 * s} h{-9 * s} v{-124 * s} l{-3 * s} {36 * s} h{-7 * s} Z" fill="{col}"/>'
    return b


def height():
    W, H = 900, 400
    yb = 340; hp = 260  # 160cm → 260px
    k = hp / 160
    b = line(40, yb, 860, yb, INK, 2)
    b += person(170, yb, hp)
    b += vdim(260, yb - hp, yb, "身長 160cm", INK, ext_from=(185, 200), fs=20, side=1)
    # chair (seat top at 40cm)
    cx = 470; sh = 40 * k
    b += f'<rect x="{cx}" y="{yb - sh}" width="{60 * k}" height="{2 * k}" fill="#c9a46a" stroke="{WOODL}" stroke-width="2"/>'
    b += f'<rect x="{cx}" y="{yb - sh + 2 * k}" width="{8}" height="{sh - 2 * k}" fill="#c9a46a"/><rect x="{cx + 60 * k - 8}" y="{yb - sh + 2 * k}" width="8" height="{sh - 2 * k}" fill="#c9a46a"/>'
    b += f'<rect x="{cx + 30 * k - 12}" y="{yb - 70 * k}" width="24" height="{70 * k}" fill="#b8925a"/>'
    b += vdim(cx + 60 * k + 60, yb - sh, yb, "40cm", RED, ext_from=(cx + 60 * k, cx + 60 * k), fs=20, side=1)
    b += vdim(cx - 40, yb - sh + 2 * k, yb, "38cm", BLUE, ext_from=(cx, cx), fs=18, side=-1)
    b += t(cx + 30 * k, yb - 70 * k - 14, "座板の厚さ2cm", 16, SUB, bold=False)
    # formula
    fx = 640
    b += t(fx, 70, "身長 × 1/4 ＝ 座面の高さ", 22, INK, "start")
    b += t(fx, 112, "160cm × 1/4 ＝ 40cm", 22, RED, "start")
    b += t(fx, 162, "座面の高さ − 座板の厚さ", 22, INK, "start")
    b += t(fx, 204, "40cm − 2cm ＝ 38cm", 22, BLUE, "start")
    b += t(fx, 236, "＝ 脚材Aの長さ（380mm）", 22, BLUE, "start")
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業1-1 けがき・切断（脚材A）
def cutA(a=380):
    W, H = 980, 330
    x0 = 40; L = 900; k = 900 / 900 * 0.995; y = 90; h = 60
    b = board(x0, y, L * k, h) + sq(x0 + 20 * k, y + 20, 20) + sq(x0 + (900 - 40) * k, y + 20, 20)
    b += ref_face(x0, y, y + h) + ref_face(x0 + 900 * k, y, y + h)
    b += t(x0, y - 52, "基準面", 18, YEL, "start") + t(x0 + 900 * k, y - 52, "基準面", 18, YEL, "end")
    X = lambda mm: x0 + mm * k
    cuts = [(450, "①"), (a + 2, "②"), (900 - a - 2, "③")]
    fins = [(a, "④"), (900 - a, "⑤")]
    for mm, lab in cuts:
        b += line(X(mm), y - 26, X(mm), y + h + 6, RED, 2.6)
    for mm, lab in fins:
        b += line(X(mm), y - 26, X(mm), y + h + 6, BLUE, 2.6, "7 5")
    b += t(X(450), y - 32, "①", 18, RED) + t(X(a + 2) + 11, y - 32, "②", 18, RED) + t(X(900 - a - 2) - 11, y - 32, "③", 18, RED)
    b += t(X(a) - 11, y - 32, "④", 18, BLUE) + t(X(900 - a) + 11, y - 32, "⑤", 18, BLUE)
    yb = y + h
    b += hdim(X(0), X(a), yb + 30, f"{a}（仕上がり寸法線）", BLUE, (yb, yb), 16)
    b += hdim(X(900 - a), X(900), yb + 30, f"{a}（仕上がり寸法線）", BLUE, (yb, yb), 16)
    b += hdim(X(0), X(a + 2), yb + 64, f"{a + 2}（切断線）", RED, (yb, yb), 16)
    b += hdim(X(900 - a - 2), X(900), yb + 64, f"{a + 2}（切断線）", RED, (yb, yb), 16)
    b += hdim(X(0), X(450), yb + 98, "450", INK, (yb, yb), 16) + hdim(X(450), X(900), yb + 98, "450", INK, (yb, yb), 16)
    b += hdim(X(0), X(900), yb + 132, "900", INK, (yb, yb), 16)
    b += line(560, 28, 586, 28, RED, 3) + t(592, 34, "切断線", 16, INK, "start", False)
    b += line(680, 28, 706, 28, BLUE, 3, "7 5") + t(712, 34, "仕上がり寸法線", 16, INK, "start", False)
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業1-2 脚材B
def cutB(a=380):
    W, H = 980, 300
    x0 = 120; k = 1.4; y = 80; h = 60 * 1.0
    X = lambda mm: x0 + mm * k
    b = board(x0, y, 540 * k, h) + sq(X(110), y + 20, 20 * k)
    b += ref_face(x0, y, y + h) + t(x0, y - 18, "基準面（上）", 18, YEL, "start")
    b += line(X(a + 92), y - 22, X(a + 92), y + h + 6, RED, 2.6) + line(X(a + 90), y - 22, X(a + 90), y + h + 6, BLUE, 2.6, "7 5")
    b += f'<rect x="{X(a + 92):.1f}" y="{y}" width="{X(540) - X(a + 92):.1f}" height="{h}" fill="#7a6a58" fill-opacity=".2"/>'
    b += t(X(a + 92) + 6, y - 28, "切断線", 16, RED, "start") + t(X(a + 90) - 6, y - 28, "仕上がり寸法線", 16, BLUE, "end")
    yb = y + h
    b += hdim(X(0), X(90), yb + 30, "90", INK, (yb, yb), 16) + hdim(X(90), X(a + 90), yb + 30, f"{a}（脚材Aの長さ）", INK, (yb, yb), 16)
    b += hdim(X(0), X(a + 90), yb + 64, f"{a + 90}（仕上がり寸法線）", BLUE, (yb, yb), 16)
    b += hdim(X(0), X(a + 92), yb + 98, f"{a + 92}（切断線）", RED, (yb, yb), 16)
    b += hdim(X(0), X(540), yb + 132, "540", INK, (yb, yb), 16)
    b += t(X(130) + 20, y + h / 2 + 6, "角ほぞ穴", 16, SUB, "start", False)
    return svg(W, H, b)


# ------------------------------------------------------------------ 二段キリの断面
def kiri_section(x, y, s=5.2):
    """Cross-section of a 20mm board drilled with a stepped bit (Φ8 × 10 deep, then Φ2.5 through)."""
    w = 60 * s; h = 20 * s
    b = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{WOOD}" stroke="{WOODL}" stroke-width="2"/>'
    for i in range(1, 5):  # growth rings
        b += f'<path d="M{x} {y + h * i / 5} q{w / 2} {-14} {w} 0" fill="none" stroke="#c9a46a" stroke-width="1.2"/>'
    cx = x + w / 2
    b += f'<rect x="{cx - 4 * s}" y="{y}" width="{8 * s}" height="{10 * s}" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'
    b += f'<rect x="{cx - 1.25 * s}" y="{y + 10 * s}" width="{2.5 * s}" height="{10 * s}" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'
    b += line(x, y - 2, x + w, y - 2, BLUE, 4)
    b += t(x + w + 10, y + 6, "木裏（外側）", 15, BLUE, "start") + t(x + w + 10, y + h + 4, "木表", 15, SUB, "start", False)
    b += hdim(cx - 4 * s, cx + 4 * s, y - 30, "Φ8", INK, (y, y), 16)
    b += hdim(cx - 1.25 * s - 26, cx + 1.25 * s + 26, y + h + 34, "", INK, None, 16) if False else ""
    b += t(cx + 22, y + h + 30, "Φ2.5", 16, INK, "start") + line(cx, y + h, cx + 18, y + h + 22, SUB, 1.4)
    b += vdim(x - 30, y, y + 10 * s, "10", INK, (cx - 4 * s, x), 15, side=-1)
    b += vdim(x - 62, y, y + h, "20", INK, (x, x), 15, side=-1)
    return b


def holes(kind="A"):
    W, H = 980, 380
    k = 1.55
    x0 = 110; y = 110; h = 60 * k
    L = 300 if kind == "A" else 300
    X = lambda mm: x0 + mm * k
    b = f'<path d="M{x0} {y} H{X(L)} l-12 {h * 0.3} l14 {h * 0.4} l-12 {h * 0.3} H{x0} Z" fill="{WOOD}" stroke="{WOODL}" stroke-width="2.5"/>'
    b += ref_face(x0, y, y + h) + t(x0 - 6, y + h + 64, "基準面", 18, YEL, "start")
    if kind == "A":
        mort = (20, 40); hs = (10, 50)
        title = "脚材A（2本とも）"
    else:
        mort = (110, 130); hs = (100, 140)
        title = "脚材B"
    b += sq(X(mort[0]), y + 20 * k, 20 * k)
    for hx in hs:
        b += f'<circle cx="{X(hx):.1f}" cy="{y + 30 * k:.1f}" r="{4 * k}" fill="#ffffff" stroke="{INK}" stroke-width="2"/><circle cx="{X(hx):.1f}" cy="{y + 30 * k:.1f}" r="2" fill="{INK}"/>'
    b += line(X(0), y + 30 * k, X(hs[1]) + 30, y + 30 * k, SUB, 1.2, "10 4 2 4")
    b += hdim(X(0), X(hs[0]), y - 16, str(hs[0]), RED, (y, y), 16)
    b += hdim(X(0), X(hs[1]), y - 44 if kind == "A" else y - 16, str(hs[1]), RED, (y, y), 16) if kind == "A" else hdim(X(hs[0]), X(hs[1]), y - 16, str(hs[1] - hs[0]), RED, (y, y), 16)
    yb = y + h
    b += hdim(X(mort[0]), X(mort[1]), yb + 28, "20", INK, (yb, yb), 15)
    if kind == "A":
        b += hdim(X(0), X(mort[0]), yb + 28, "20", INK, (yb, yb), 15)
    else:
        b += hdim(X(0), X(mort[0]), yb + 28, "110", INK, (yb, yb), 15)
    b += vdim(x0 - 30, y, y + 30 * k, "30", INK, (x0, x0), 15) + vdim(x0 - 64, y, y + h, "60", INK, (x0, x0), 15)
    b += t(X(L) - 10, y - 18, title, 20, INK, "end")
    b += t(X(hs[1]) + 36, y + 30 * k + 6, "二段キリ（8×2.5）2か所", 16, INK, "start")
    b += kiri_section(620, 230, 4.2) if False else ""
    # cross-section on the right
    bx = 600
    b += f'<rect x="{bx - 40}" y="{190}" width="{392}" height="{185}" fill="none" stroke="{BLUE}" stroke-width="1.5"/>'
    b += t(bx + 156, 212, "二段キリの穴の断面（木裏から穴をあける）", 15, BLUE)
    b += kiri_section(bx + 50, 268, 3.3)
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業3 座板
def seat():
    W, H = 980, 480
    s = 1.45
    ox1, oy = 70, 400  # square: front at bottom
    P = lambda ox, x, y: (ox + x * s, oy - y * s)
    b = f'<rect x="{ox1}" y="{oy - 220 * s}" width="{220 * s}" height="{220 * s}" fill="#f5e6c6" stroke="{WOODL}" stroke-width="2.5"/>'
    for x in (50, 110, 170):
        b += line(ox1 + x * s, oy - 220 * s, ox1 + x * s, oy, SUB, 1, "6 5")
    for y in (50, 170):
        b += line(ox1, oy - y * s, ox1 + 220 * s, oy - y * s, SUB, 1, "6 5")
    for (x, y) in ((50, 50), (170, 50), (110, 170)):
        b += f'<circle cx="{ox1 + x * s}" cy="{oy - y * s}" r="6" fill="#fff" stroke="{INK}" stroke-width="2"/>'
    b += hdim(ox1, ox1 + 220 * s, oy + 30, "220", INK, (oy, oy), 16)
    b += t(ox1 + 110 * s, 30, "穴あけ（二段キリ）", 18, INK)
    b += t(ox1 + 110 * s, oy + 66, "前", 16, SUB)
    # arrow
    b += f'<path d="M{ox1 + 220 * s + 14} {oy - 110 * s} h40 v-12 l26 22 l-26 22 v-12 h-40 Z" fill="{BLUE}"/>'
    ox2 = 540
    poly = [(0, 0), (220, 0), (220, 80), (140, 220), (80, 220), (0, 80)]
    b += f'<rect x="{ox2}" y="{oy - 220 * s}" width="{220 * s}" height="{220 * s}" fill="none" stroke="#b9a58a" stroke-width="1.6" stroke-dasharray="7 6"/>'
    b += f'<path d="M{" L".join(f"{ox2 + x * s:.1f} {oy - y * s:.1f}" for x, y in poly)} Z" fill="#f5e6c6" stroke="{WOODL}" stroke-width="2.5"/>'
    b += line(ox2, oy - 80 * s, ox2 + 80 * s, oy - 220 * s, RED, 3) + line(ox2 + 220 * s, oy - 80 * s, ox2 + 140 * s, oy - 220 * s, RED, 3)
    for (x, y) in ((50, 50), (170, 50), (110, 170)):
        b += f'<circle cx="{ox2 + x * s}" cy="{oy - y * s}" r="6" fill="#fff" stroke="{INK}" stroke-width="2"/>'
    yt = oy - 220 * s
    b += hdim(ox2, ox2 + 80 * s, yt - 18, "80", RED, (yt, yt), 16) + hdim(ox2 + 140 * s, ox2 + 220 * s, yt - 18, "80", RED, (yt, yt), 16)
    b += vdim(ox2 + 220 * s + 34, oy - 80 * s, oy, "80", RED, (ox2 + 220 * s, ox2 + 220 * s), 16, side=1)
    b += vdim(ox2 - 34, oy - 220 * s, oy, "220", INK, (ox2, ox2), 16)
    b += hdim(ox2, ox2 + 220 * s, oy + 30, "220", INK, (oy, oy), 16)
    b += t(ox2 + 110 * s, oy + 66, "前", 16, SUB)
    b += t(ox2 + 220 * s + 14, oy - 190 * s, "切断線", 16, RED, "start")
    b += t(ox2 + 110 * s, 30, "参考例：後ろの角を切る", 18, INK)
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業4 軽量化
def keiryo():
    W, H = 980, 330
    k = 2.2; x0 = 60; y = 80; h = 60 * k
    L = 380
    X = lambda mm: x0 + (mm) * k * 0.95
    xb = X(L)
    b = f'<path d="M{x0} {y} H{xb} V{y + h - 30 * k} L{X(L - 200)} {y + h} H{x0} Z" fill="{WOOD}" stroke="{WOODL}" stroke-width="2.5"/>'
    b += f'<path d="M{X(L - 200)} {y + h} L{xb} {y + h - 30 * k} V{y + h} Z" fill="{RED}" fill-opacity=".22" stroke="{RED}" stroke-width="2.4" stroke-dasharray="8 6"/>'
    b += sq(X(20), y + 20 * k, 20 * k * 0.95)
    for hx in (10, 50):
        b += f'<circle cx="{X(hx)}" cy="{y + 30 * k}" r="7" fill="#fff" stroke="{INK}" stroke-width="2"/>'
    b += ref_face(x0, y, y + h) + t(x0, y - 50, "上（基準面）", 18, YEL, "start") + t(xb, y - 50, "下（床側）", 18, INK, "end")
    yb = y + h
    b += hdim(X(L - 200), xb, yb + 30, "200", RED, (yb, yb), 16) + hdim(X(0), X(L - 200), yb + 30, "180", INK, (yb, yb), 16)
    b += hdim(X(0), xb, yb + 66, "380（身長160cmの場合）", INK, (yb, yb), 16)
    b += vdim(xb + 34, y + h - 30 * k, y + h, "30", RED, (xb, xb), 16, side=1)
    b += vdim(xb + 76, y, y + h, "60", INK, (xb, xb), 16, side=1)
    b += t(xb - 130, y + h - 6, "カット", 18, RED)
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業5 脚材Bの穴（参考例）
def legB_examples():
    W, H = 980, 470
    k = 2.6
    b = ""
    designs = [("例1　Φ20を2つ", [(20, 20, 20), (40, 40, 20)]), ("例2　大きな穴1つ", [(30, 32, 30)]), ("例3　大きさを変えて3つ", [(30, 12, 10), (30, 32, 16), (30, 56, 20)])]
    for i, (name, hs) in enumerate(designs):
        x0 = 90 + i * 310; y0 = 60
        b += f'<path d="M{x0} {y0 + 150 * k * 0.9} V{y0} H{x0 + 60 * k} V{y0 + 150 * k * 0.9}" fill="{WOOD}" stroke="{WOODL}" stroke-width="2.5"/>'
        b += f'<rect x="{x0 - 30}" y="{y0 + 70 * k}" width="{60 * k + 60}" height="{20 * k}" fill="#e6cfa0" fill-opacity=".9" stroke="{WOODL}" stroke-width="1.5"/>'
        b += t(x0 + 30 * k, y0 + 80 * k + 6, "座板", 15, SUB, bold=False)
        for (hx, hy, d) in hs:
            b += f'<circle cx="{x0 + hx * k}" cy="{y0 + hy * k}" r="{d / 2 * k}" fill="#fff" stroke="{BLUE}" stroke-width="2.5"/>'
            b += t(x0 + hx * k, y0 + hy * k + 6, f"Φ{d}", 14, BLUE)
        b += t(x0 + 30 * k, y0 - 18, name, 18, INK)
    b += hdim(90, 90 + 60 * k, 60 + 150 * k * 0.9 + 30, "60", INK, (60 + 150 * k * 0.9, 60 + 150 * k * 0.9), 15)
    return svg(W, H, b)


# ------------------------------------------------------------------ 等角図（組み立て）
C30, S30 = math.cos(math.radians(30)), 0.5


def iso(x, y, z, ox, oy, k):
    yy = 220 - y  # chair front (y=0) faces the viewer
    return (ox + (x - yy) * C30 * k, oy + (x + yy) * S30 * k - z * k)


COL = {"wood": ("#f6e4bf", "#e5c991", "#d2b074"), "new": ("#ffd29a", "#f5ad5c", "#e08f3c"), "seat": ("#fbefd5", "#ecd6a8", "#dcc08c")}


def box(b0, b1, ox, oy, k, col):
    (x0, y0, z0), (x1, y1, z1) = b0, b1
    top, side1, side2 = COL[col]
    P = lambda x, y, z: "%.1f %.1f" % iso(x, y, z, ox, oy, k)
    s = ""
    s += f'<path d="M{P(x0, y0, z1)} L{P(x1, y0, z1)} L{P(x1, y1, z1)} L{P(x0, y1, z1)} Z" fill="{top}" stroke="{WOODL}" stroke-width="1.6"/>'
    s += f'<path d="M{P(x0, y0, z0)} L{P(x1, y0, z0)} L{P(x1, y0, z1)} L{P(x0, y0, z1)} Z" fill="{side1}" stroke="{WOODL}" stroke-width="1.6"/>'  # front (y min)
    s += f'<path d="M{P(x1, y0, z0)} L{P(x1, y1, z0)} L{P(x1, y1, z1)} L{P(x1, y0, z1)} Z" fill="{side2}" stroke="{WOODL}" stroke-width="1.6"/>'  # right (x max)
    return s


def prism(poly, z0, z1, ox, oy, k, col):
    top, side1, side2 = COL[col]
    P = lambda x, y, z: "%.1f %.1f" % iso(x, y, z, ox, oy, k)
    s = ""
    n = len(poly)
    for i in range(n):
        (xa, ya), (xb, yb) = poly[i], poly[(i + 1) % n]
        nx, ny = (yb - ya), -(xb - xa)  # outward normal for counter-clockwise polygon in (x, y)
        # visible if it faces the front (−y) or the right (+x)
        if nx * 1 + ny * (-1) > 0:
            fill = side2 if nx > abs(ny) else side1
            s += f'<path d="M{P(xa, ya, z0)} L{P(xb, yb, z0)} L{P(xb, yb, z1)} L{P(xa, ya, z1)} Z" fill="{fill}" stroke="{WOODL}" stroke-width="1.6"/>'
    s += f'<path d="M{" L".join(P(x, y, z1) for x, y in poly)} Z" fill="{top}" stroke="{WOODL}" stroke-width="1.6"/>'
    return s


def chair(step, hexseat=False, la=380):
    """step: 1 legsA+ヌキA, 2 +ヌキB, 3 +脚材B, 4 +座板 (the newest part is highlighted)."""
    W, H = 760, 580
    k = 0.82; ox, oy = 410, 372
    lb = la + 90
    parts = []  # (sort key, svg)
    def add(b0, b1, col):
        cx, cy, cz = [(a + c) / 2 for a, c in zip(b0, b1)]
        parts.append(((cx + (220 - cy) + cz) - 0.001 * (b1[2] - b0[2]), box(b0, b1, ox, oy, k, col)))
    top = la
    add((0, 0, 0), (20, 60, top), "new" if step == 1 else "wood")
    add((200, 0, 0), (220, 60, top), "new" if step == 1 else "wood")
    add((20, 20, top - 60), (200, 40, top), "new" if step == 1 else "wood")
    if step >= 2:
        add((100, 0, top - 60), (120, 200, top), "new" if step == 2 else "wood")
    if step >= 3:
        add((80, 200, 0), (140, 220, lb), "new" if step == 3 else "wood")
    # painter's order: far first
    parts.sort(key=lambda p: p[0])
    body = "".join(p[1] for p in parts)
    if step >= 4:
        poly = [(0, 0), (220, 0), (220, 80), (140, 220), (80, 220), (0, 80)] if hexseat else [(0, 0), (220, 0), (220, 220), (0, 220)]
        seat_svg = prism(poly, top, top + 20, ox, oy, k, "new" if step == 4 else "seat")
        # leg B rises through the back of the seat: draw its part above the seat again on top
        legb_top = box((80, 200, top + 20), (140, 220, lb), ox, oy, k, "wood")
        body += seat_svg + legb_top
    return svg(W, H, body)


# ------------------------------------------------------------------ 木ネジ・釘の打ち方（◎×）
def screw_ok():
    W, H = 900, 300
    b = ""
    items = [("◎ 垂直におろす", 0, GRN), ("× ななめにならないように", 18, RED), ("奥までしっかりねじ込む", 0, BLUE)]
    for i, (lab, ang, col) in enumerate(items):
        x = 150 + i * 300; y = 120
        b += f'<rect x="{x - 70}" y="{y}" width="140" height="44" fill="{WOOD}" stroke="{WOODL}" stroke-width="2"/>'
        b += f'<rect x="{x - 70}" y="{y + 44}" width="140" height="60" fill="#e6cfa0" stroke="{WOODL}" stroke-width="2"/>'
        depth = 92 if i == 2 else 62
        b += f'<g transform="rotate({ang} {x} {y})"><rect x="{x - 4}" y="{y - 60}" width="8" height="{60 + depth}" fill="#9aa3a8" stroke="{INK}" stroke-width="1.5"/>'
        b += f'<rect x="{x - 12}" y="{y - (10 if i != 2 else -2)}" width="24" height="8" fill="#9aa3a8" stroke="{INK}" stroke-width="1.5"/></g>' if False else f'<rect x="{x - 12}" y="{y - 66}" width="24" height="8" fill="#9aa3a8" stroke="{INK}" stroke-width="1.5"/></g>'
        b += t(x, 270, lab, 19, col)
    b += t(450, 34, "座板（上）とヌキ（下）を木ネジ・釘で留める", 18, INK)
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業8 埋め木
def umeki():
    W, H = 980, 300
    b = ""
    steps = ["1 穴に接着剤", "2 ダボを差し込む", "3 はみ出しをふく", "4 ダボ切りのこで切る", "5 サンダーで平らに"]
    for i, lab in enumerate(steps):
        x = 30 + i * 190; y = 130; w = 160; h = 70
        b += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{WOOD}" stroke="{WOODL}" stroke-width="2"/>'
        cx = x + w / 2
        b += f'<rect x="{cx - 16}" y="{y}" width="32" height="34" fill="#ffffff" stroke="{INK}" stroke-width="1.6"/>'
        b += f'<rect x="{cx - 4}" y="{y + 34}" width="8" height="30" fill="#9aa3a8" stroke="{INK}" stroke-width="1.2"/>'
        if i == 0:
            b += f'<rect x="{cx - 15}" y="{y + 22}" width="30" height="11" fill="#f7f3df" stroke="#c9b87a"/>'
            b += f'<path d="M{cx + 10} {y - 70} l10 -6 v50 l-10 8 Z" fill="#e8e0c0" stroke="{INK}"/>'
        if i in (1, 2):
            b += f'<rect x="{cx - 15}" y="{y - 40}" width="30" height="73" fill="#d9b277" stroke="{WOODL}" stroke-width="1.6"/>'
        if i == 1:
            b += f'<path d="M{cx - 15} {y} q-10 6 -20 0 M{cx + 15} {y} q10 6 20 0" stroke="#e0d7a8" stroke-width="5" fill="none"/>'
        if i == 3:
            b += f'<rect x="{cx - 15}" y="{y - 6}" width="30" height="39" fill="#d9b277" stroke="{WOODL}" stroke-width="1.6"/>'
            b += f'<rect x="{cx - 70}" y="{y - 14}" width="140" height="8" fill="#9aa3a8" stroke="{INK}"/>'
        if i == 4:
            b += f'<rect x="{cx - 15}" y="{y}" width="30" height="33" fill="#d9b277" stroke="{WOODL}" stroke-width="1.6"/>'
        b += t(cx, 250, lab, 17, INK)
    b += t(490, 40, "ネジの頭の穴（Φ8）を、ダボでふさぐ（埋め木）", 19, INK)
    return svg(W, H, b)


# ------------------------------------------------------------------ 作業9 やすりの番手
def sand():
    W, H = 900, 260
    b = ""
    for i, (n, lab, dots, col) in enumerate([("#80", "全体の形を整える", 7, "#b88a4a"), ("#120", "みがく", 12, "#c9a06a"), ("#240", "なめらかに仕上げる", 20, "#e0c08e")]):
        x = 60 + i * 280; y = 60; w = 220; h = 110
        b += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{col}" stroke="{WOODL}" stroke-width="2"/>'
        step = w / dots
        r = 6 - i * 1.8
        for a in range(dots):
            for c in range(int(h / step)):
                b += f'<circle cx="{x + step / 2 + a * step:.1f}" cy="{y + step / 2 + c * step:.1f}" r="{max(1.2, r):.1f}" fill="#5a4632" fill-opacity=".55"/>'
        b += t(x + w / 2, y + h + 34, f"{i + 1}. {n}", 22, INK) + t(x + w / 2, y + h + 62, lab, 17, SUB, bold=False)
    b += t(450, 34, "番手が小さいほど目があらく、大きいほど細かい", 18, INK)
    return svg(W, H, b)


if __name__ == "__main__":
    out = {"parts": parts(), "height": height(), "cutA": cutA(), "cutB": cutB(), "holeA": holes("A"), "holeB": holes("B"),
           "seat": seat(), "keiryo": keiryo(), "legB": legB_examples(), "asm1": chair(1), "asm2": chair(2), "asm3": chair(3),
           "asm4": chair(4, hexseat=True), "done": chair(5, hexseat=True), "screw": screw_ok(), "umeki": umeki(), "sand": sand()}
    for k, v in out.items():
        open(f"src/{k}.svg", "w").write(v)
    print("ok", len(out))
