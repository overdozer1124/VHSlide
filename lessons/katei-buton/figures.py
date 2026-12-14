#!/usr/bin/env python3
"""ほっこりTheぶ〜トン：作り方説明書の図を描き直す → src/*.svg

寸法線はかならず両端に引出線を付ける。布の表は白、裏（接着芯側）は灰色で表す（説明書と同じ）。"""
import math
import os

F = 'font-family="IPAPGothic, IPAGothic, sans-serif"'
INK = "#3f3a44"; SUB = "#7a7078"; RED = "#d0455e"; BLUE = "#3f74a8"; GRN = "#4f8f45"
FACE = "#ffffff"; URA = "#cfcfd4"; PINK = "#f6c4cf"; PINKD = "#e58fa2"; BLACK = "#2f2a30"; BEAR = "#d9bfa3"; FELT = "#fbe3e8"
os.makedirs("src", exist_ok=True)


def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" {F}>\n<rect width="{w}" height="{h}" fill="#ffffff"/>\n{body}</svg>\n'


def t(x, y, s, fs=20, col=INK, anchor="middle", bold=True, rot=None):
    tr = f' transform="rotate({rot} {x:.1f} {y:.1f})"' if rot is not None else ""
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{fs}" fill="{col}" text-anchor="{anchor}"{" font-weight=\"700\"" if bold else ""}{tr}>{s}</text>'


def line(x1, y1, x2, y2, col=INK, w=2, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{col}" stroke-width="{w}" stroke-linecap="round"{d}/>'


def head(x, y, ang, col, size=11):
    a1, a2 = ang + 0.38, ang - 0.38
    return f'<path d="M{x:.1f} {y:.1f} L{x + size * math.cos(a1):.1f} {y + size * math.sin(a1):.1f} L{x + size * math.cos(a2):.1f} {y + size * math.sin(a2):.1f} Z" fill="{col}"/>'


def hdim(x1, x2, y, label, col=INK, ext=None, fs=18):
    """横の寸法線。ext=(y1, y2)：両端の引出線をその高さから引く。"""
    b = ""
    if ext:
        b += line(x1, ext[0], x1, y + 8, SUB, 1.3) + line(x2, ext[1], x2, y + 8, SUB, 1.3)
    b += line(x1, y, x2, y, col, 1.8) + head(x1, y, 0, col) + head(x2, y, math.pi, col)
    return b + t((x1 + x2) / 2, y - 7, label, fs, col)


def vdim(x, y1, y2, label, col=INK, ext=None, fs=18, side=1):
    b = ""
    if ext:
        b += line(ext[0], y1, x + 8 * side, y1, SUB, 1.3) + line(ext[1], y2, x + 8 * side, y2, SUB, 1.3)
    b += line(x, y1, x, y2, col, 1.8) + head(x, y1, math.pi / 2, col) + head(x, y2, -math.pi / 2, col)
    return b + t(x + side * 10, (y1 + y2) / 2 + 6, label, fs, col, "start" if side > 0 else "end")


def badge(x, y, s, col=INK):
    """（表）（裏）の丸囲み文字。"""
    return f'<circle cx="{x:.1f}" cy="{y - 6:.1f}" r="11" fill="#fff" stroke="{col}" stroke-width="1.6"/>' + t(x, y, s, 14, col)


def face_path(cx, cy, w, h):
    return (f"M{cx - w / 2:.1f} {cy + h * .15:.1f} C{cx - w / 2:.1f} {cy - h * .75:.1f} {cx + w / 2:.1f} {cy - h * .75:.1f} {cx + w / 2:.1f} {cy + h * .15:.1f} "
            f"C{cx + w / 2:.1f} {cy + h * .5:.1f} {cx + w * .3:.1f} {cy + h * .5:.1f} {cx:.1f} {cy + h * .5:.1f} "
            f"C{cx - w * .3:.1f} {cy + h * .5:.1f} {cx - w / 2:.1f} {cy + h * .5:.1f} {cx - w / 2:.1f} {cy + h * .15:.1f} Z")


def mouth(cx, y, s, col=INK):
    return f'<path d="M{cx - 10 * s:.1f} {y:.1f} q{5 * s:.1f} {7 * s:.1f} {10 * s:.1f} 0 q{5 * s:.1f} {7 * s:.1f} {10 * s:.1f} 0" fill="none" stroke="{col}" stroke-width="{2.2 * s:.1f}" stroke-linecap="round"/>'


def whiskers(cx, y, s, half):
    b = ""
    for k in (-1, 0, 1):
        x0 = cx + half * (46 * s); x1 = cx + half * (62 * s)
        b += line(x0, y + k * 4 * s, x1, y + k * 10 * s, INK, 1.8 * s)
    return b


def cat_ears(cx, cy, s, fill=FACE, inner=True, sw=2.4):
    """ネコの耳：付け根の2点を顔の輪郭の上にのせ、先を外ななめ上へ。"""
    w, h = 200 * s, 150 * s
    b = ""
    for d in (-1, 1):
        xi, xo = cx + d * 26 * s, cx + d * 82 * s
        yi, _ = _outline_point(cx, cy, w, h, xi)
        yo, _ = _outline_point(cx, cy, w, h, xo)
        ax, ay = cx + d * 72 * s, cy - h * .5 - 30 * s
        b += f'<path d="M{xi:.1f} {yi + 2 * s:.1f} L{ax:.1f} {ay:.1f} L{xo:.1f} {yo + 2 * s:.1f} Z" fill="{fill}" stroke="{INK}" stroke-width="{sw * s:.1f}" stroke-linejoin="round"/>'
        if inner:
            mx, my = (xi + xo) / 2, (yi + yo) / 2
            b += f'<path d="M{xi + (mx - xi) * .25:.1f} {yi + (my - yi) * .25 + 3 * s:.1f} L{ax + (mx - ax) * .25:.1f} {ay + (my - ay) * .25:.1f} L{xo + (mx - xo) * .25:.1f} {yo + (my - yo) * .25 + 3 * s:.1f} Z" fill="{PINK}"/>'
    return b


def animal(kind, cx, cy, s=1.0, ears=True):
    """完成した顔。cx, cy は顔の中心。s は大きさ（1で幅200px）。"""
    w, h = 200 * s, 150 * s
    fill = BEAR if kind == "kuma" else FACE
    b = ""
    top = cy - h * .5
    if ears:
        if kind == "neko":
            b += cat_ears(cx, cy, s, fill)
        elif kind in ("panda", "kuma"):
            col = BLACK if kind == "panda" else fill
            for d in (-1, 1):
                b += f'<circle cx="{cx + d * 68 * s:.1f}" cy="{top + 12 * s:.1f}" r="{27 * s:.1f}" fill="{col}" stroke="{INK}" stroke-width="{2.4 * s:.1f}"/>'
    b += f'<path d="{face_path(cx, cy, w, h)}" fill="{fill}" stroke="{INK}" stroke-width="{2.6 * s:.1f}"/>'
    if ears and kind == "buta":
        for d in (-1, 1):
            ax, ay = cx + d * 38 * s, top + 8 * s      # fold line (inner end)
            bx, by = cx + d * 88 * s, top + 34 * s     # fold line (outer end, on the head outline)
            mx, my = cx + d * 70 * s, top - 14 * s     # top of the fold (ear thickness above the head)
            tx, ty = cx + d * 76 * s, top + 64 * s     # tip of the flap, hanging down onto the face
            b += f'<path d="M{ax:.1f} {ay:.1f} Q{mx:.1f} {my - 10 * s:.1f} {bx:.1f} {by:.1f} Z" fill="{fill}" stroke="{INK}" stroke-width="{2.2 * s:.1f}" stroke-linejoin="round"/>'
            b += f'<path d="M{ax:.1f} {ay:.1f} Q{(ax + tx) / 2 - d * 2 * s:.1f} {(ay + ty) / 2 + 6 * s:.1f} {tx:.1f} {ty:.1f} Q{(bx + tx) / 2 + d * 6 * s:.1f} {(by + ty) / 2:.1f} {bx:.1f} {by:.1f} Q{mx:.1f} {(ay + by) / 2 + 2 * s:.1f} {ax:.1f} {ay:.1f} Z" fill="{fill}" stroke="{INK}" stroke-width="{2.2 * s:.1f}" stroke-linejoin="round"/>'
    ey = cy + 6 * s
    if kind == "panda":
        for d in (-1, 1):
            b += f'<ellipse cx="{cx + d * 42 * s:.1f}" cy="{ey:.1f}" rx="{20 * s:.1f}" ry="{15 * s:.1f}" transform="rotate({d * 25} {cx + d * 42 * s:.1f} {ey:.1f})" fill="{BLACK}"/>'
            b += f'<circle cx="{cx + d * 38 * s:.1f}" cy="{ey - 2 * s:.1f}" r="{3.5 * s:.1f}" fill="#fff"/>'
    else:
        for d in (-1, 1):
            b += f'<circle cx="{cx + d * 44 * s:.1f}" cy="{ey:.1f}" r="{9 * s:.1f}" fill="{BLACK}"/>'
    if kind in ("panda", "kuma"):
        for d in (-1, 1):
            b += f'<ellipse cx="{cx + d * 66 * s:.1f}" cy="{cy + 34 * s:.1f}" rx="{19 * s:.1f}" ry="{13 * s:.1f}" fill="{PINK}"/>'
    if kind == "buta":
        b += f'<ellipse cx="{cx:.1f}" cy="{cy + 30 * s:.1f}" rx="{28 * s:.1f}" ry="{20 * s:.1f}" fill="{PINK}" stroke="{INK}" stroke-width="{2 * s:.1f}"/>'
        for d in (-1, 1):
            b += f'<ellipse cx="{cx + d * 10 * s:.1f}" cy="{cy + 30 * s:.1f}" rx="{4.5 * s:.1f}" ry="{8 * s:.1f}" fill="#fff" stroke="{INK}" stroke-width="{1.6 * s:.1f}"/>'
    else:
        b += f'<path d="M{cx - 10 * s:.1f} {cy + 18 * s:.1f} h{20 * s:.1f} q0 {9 * s:.1f} {-10 * s:.1f} {12 * s:.1f} q{-10 * s:.1f} {-3 * s:.1f} {-10 * s:.1f} {-12 * s:.1f} Z" fill="{BLACK}"/>'
        b += line(cx, cy + 30 * s, cx, cy + 34 * s, INK, 2.2 * s) + mouth(cx, cy + 34 * s, s)
    if kind == "neko":
        b += whiskers(cx, cy + 26 * s, s, -1) + whiskers(cx, cy + 26 * s, s, 1)
    return b


# ------------------------------------------------------------------ 完成（4種類）
def animals():
    b = ""
    names = [("buta", "ブタ"), ("neko", "ネコ"), ("panda", "パンダ"), ("kuma", "クマ")]
    for i, (k, n) in enumerate(names):
        x = 120 + i * 220
        b += animal(k, x, 170, 0.92) + t(x, 300, n, 24, INK)
    return svg(920, 330, b)


# ------------------------------------------------------------------ ① 接着芯を貼る
def iron():
    b = ""
    # cross-section: fleece (back side up) + interfacing with glue dots facing the fleece
    x0, y = 70, 230
    b += f'<rect x="{x0}" y="{y}" width="520" height="34" rx="6" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'
    b += t(x0 + 260, y + 24, "フリース", 18, INK)
    b += f'<rect x="{x0}" y="{y - 18}" width="520" height="12" fill="{URA}" stroke="{INK}" stroke-width="1.6"/>'
    for i in range(26):
        b += f'<circle cx="{x0 + 10 + i * 20}" cy="{y - 4}" r="3" fill="{SUB}"/>'
    b += line(x0 + 530, y - 12, x0 + 600, y - 60, SUB, 1.3) + t(x0 + 606, y - 64, "接着芯（型紙プリント）", 17, INK, "start")
    b += line(x0 + 530, y - 3, x0 + 600, y + 4, SUB, 1.3) + t(x0 + 606, y + 10, "のり（ザラザラした面）は", 16, INK, "start", False)
    b += t(x0 + 606, y + 32, "フリース側に向ける", 16, INK, "start", False)
    # iron
    ix, iy = 300, y - 28
    b += f'<path d="M{ix - 120} {iy} L{ix + 70} {iy} Q{ix + 120} {iy} {ix + 130} {iy - 60} L{ix - 90} {iy - 60} Q{ix - 120} {iy - 60} {ix - 120} {iy - 20} Z" fill="#9fb7c9" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="M{ix - 60} {iy - 60} Q{ix - 50} {iy - 118} {ix + 40} {iy - 112} Q{ix + 70} {iy - 108} {ix + 70} {iy - 60}" fill="none" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>'
    b += f'<path d="M{ix - 60} {iy - 60} Q{ix - 50} {iy - 118} {ix + 40} {iy - 112} Q{ix + 70} {iy - 108} {ix + 70} {iy - 60}" fill="none" stroke="#5c6f80" stroke-width="7" stroke-linecap="round"/>'
    b += t(ix, 30, "アイロン（低温・スチームなし）", 20, RED)
    b += t(330, 320, "接着芯を貼った面が、布の裏になる", 20, INK)
    return svg(920, 340, b)


# ------------------------------------------------------------------ ① 耳を裁断する
def ear_a_path(cx, by, w, h):
    """耳A：ふくらんだ三角。下の辺もゆるい弧。"""
    return (f"M{cx - w / 2:.1f} {by:.1f} Q{cx - w * .30:.1f} {by - h * .55:.1f} {cx:.1f} {by - h:.1f} "
            f"Q{cx + w * .30:.1f} {by - h * .55:.1f} {cx + w / 2:.1f} {by:.1f} Q{cx:.1f} {by + h * .10:.1f} {cx - w / 2:.1f} {by:.1f} Z")


def ear_b_path(cx, by, w, h):
    """耳B・パンダの耳：丸くふくらみ、下がすぼまった形。"""
    return (f"M{cx - .40 * w:.1f} {by:.1f} L{cx - .40 * w:.1f} {by - .10 * h:.1f} "
            f"C{cx - .53 * w:.1f} {by - .22 * h:.1f} {cx - .53 * w:.1f} {by - .64 * h:.1f} {cx - .30 * w:.1f} {by - .88 * h:.1f} "
            f"C{cx - .13 * w:.1f} {by - 1.04 * h:.1f} {cx + .13 * w:.1f} {by - 1.04 * h:.1f} {cx + .30 * w:.1f} {by - .88 * h:.1f} "
            f"C{cx + .53 * w:.1f} {by - .64 * h:.1f} {cx + .53 * w:.1f} {by - .22 * h:.1f} {cx + .40 * w:.1f} {by - .10 * h:.1f} "
            f"L{cx + .40 * w:.1f} {by:.1f} Z")


def cut_ears():
    b = ""
    for i in range(4):
        x = 80 + i * 100
        b += f'<path d="{ear_a_path(x, 200, 90, 110)}" fill="#fff" stroke="{INK}" stroke-width="2.2"/>'
        b += f'<path d="{ear_a_path(x, 192, 68, 92)}" fill="none" stroke="{SUB}" stroke-width="1.3" stroke-dasharray="5 4"/>'
    b += t(230, 46, "耳A：ブタ・ネコ　×4枚", 22, INK)
    for i in range(4):
        x = 530 + i * 100
        b += f'<path d="{ear_b_path(x, 200, 90, 100)}" fill="#fff" stroke="{INK}" stroke-width="2.2"/>'
        b += f'<path d="{ear_b_path(x, 192, 70, 84)}" fill="none" stroke="{SUB}" stroke-width="1.3" stroke-dasharray="5 4"/>'
    b += t(680, 46, "耳B：クマ　×4枚", 22, INK)
    b += line(40, 250, 880, 250, "#e5dde0", 1.4)
    b += line(60, 280, 100, 280, INK, 2.2) + t(108, 287, "たち切り線（この線で切る）", 18, INK, "start", False)
    b += line(420, 280, 460, 280, SUB, 1.5, "5 4") + t(468, 287, "でき上がり線（ミシンで縫う線）", 18, INK, "start", False)
    b += t(460, 326, "パンダの耳はフェルトで作るので、ここでは切らない", 19, RED)
    return svg(920, 345, b)


# ------------------------------------------------------------------ ② フェルトのパーツ
def felt_parts():
    b = ""
    cols = [("ブタ", "buta"), ("ネコ", "neko"), ("パンダ", "panda"), ("クマ", "kuma")]
    for i, (n, k) in enumerate(cols):
        x0 = 20 + i * 225
        b += f'<rect x="{x0}" y="14" width="212" height="330" rx="14" fill="#fffafb" stroke="{PINK}" stroke-width="2"/>'
        b += t(x0 + 106, 48, n, 24, INK)
        cx = x0 + 106
        items = []
        if k == "buta":
            b += f'<ellipse cx="{cx}" cy="120" rx="62" ry="44" fill="{FELT}" stroke="{INK}" stroke-width="2"/>'
            for d in (-1, 1):
                b += f'<ellipse cx="{cx + d * 22}" cy="120" rx="10" ry="18" fill="#fff" stroke="{INK}" stroke-width="1.6" stroke-dasharray="4 3"/>'
            b += t(cx, 186, "鼻（うすもも）", 16, INK, bold=False) + t(cx, 206, "穴は切り抜く", 14, SUB, bold=False)
            items = [("目（くろ）×2", "eye")]
        if k == "neko":
            for d in (-1, 1):
                b += f'<path d="M{cx + d * 48 - 34} 160 Q{cx + d * 48 - 24} 98 {cx + d * 48} 76 Q{cx + d * 48 + 24} 98 {cx + d * 48 + 34} 160 Z" fill="{FELT}" stroke="{INK}" stroke-width="2"/>'
            b += t(cx, 186, "耳の中（うすもも）×2", 16, INK, bold=False)
            items = [("目（くろ）×2", "eye"), ("鼻（くろ）", "nose")]
        if k == "panda":
            for d in (-1, 1):
                b += f'<path d="{ear_b_path(cx + d * 48, 150, 74, 68)}" fill="{BLACK}"/>'
            b += t(cx, 176, "耳（くろ）×4", 16, INK, bold=False)
            for d in (-1, 1):
                b += f'<ellipse cx="{cx + d * 42}" cy="214" rx="26" ry="18" transform="rotate({d * 25} {cx + d * 42} 214)" fill="{BLACK}"/>'
            b += t(cx, 252, "目（くろ）×2", 16, INK, bold=False)
            b += f'<ellipse cx="{cx - 48}" cy="282" rx="22" ry="14" fill="{FELT}" stroke="{INK}" stroke-width="1.6"/><ellipse cx="{cx + 8}" cy="282" rx="22" ry="14" fill="{FELT}" stroke="{INK}" stroke-width="1.6"/>'
            b += f'<path d="M{cx + 52} 276 h22 q0 10 -11 14 q-11 -4 -11 -14 Z" fill="{BLACK}"/>'
            b += t(cx, 322, "ほっぺ（うすもも）×2・鼻", 15, INK, bold=False)
        if k == "kuma":
            b += f'<ellipse cx="{cx - 48}" cy="110" rx="34" ry="22" fill="{FELT}" stroke="{INK}" stroke-width="1.8"/><ellipse cx="{cx + 48}" cy="110" rx="34" ry="22" fill="{FELT}" stroke="{INK}" stroke-width="1.8"/>'
            b += t(cx, 160, "ほっぺ（うすもも）×2", 16, INK, bold=False)
            items = [("目（くろ）×2", "eye"), ("鼻（くろ）", "nose")]
        y = 240 if k != "kuma" else 210
        for lab, typ in items:
            if typ == "eye":
                b += f'<circle cx="{cx - 24}" cy="{y}" r="15" fill="{BLACK}"/><circle cx="{cx + 24}" cy="{y}" r="15" fill="{BLACK}"/>'
            else:
                b += f'<path d="M{cx - 16} {y - 8} h32 q0 13 -16 18 q-16 -5 -16 -18 Z" fill="{BLACK}"/>'
            b += t(cx, y + 36, lab, 16, INK, bold=False)
            y += 70
    return svg(920, 360, b)


# ------------------------------------------------------------------ ② 顔を縫い付ける
def face_sew():
    b = ""
    cx, cy = 230, 200
    b += f'<path d="{face_path(cx, cy, 340, 250)}" fill="#fff" stroke="{INK}" stroke-width="2.6"/>'
    b += badge(cx - 70, cy - 62, "表") + t(cx - 104, cy - 56, "まえ", 18, INK)
    for d in (-1, 1):
        ex = cx + d * 72
        b += f'<circle cx="{ex}" cy="{cy + 8}" r="16" fill="{BLACK}"/>'
        for a in range(0, 360, 45):  # たてまつりの縫い目
            r = math.radians(a)
            b += line(ex + 14 * math.cos(r), cy + 8 + 14 * math.sin(r), ex + 19 * math.cos(r), cy + 8 + 19 * math.sin(r), "#b0a9b3", 1.2)
    b += f'<path d="M{cx - 14} {cy + 34} h28 q0 12 -14 17 q-14 -5 -14 -17 Z" fill="{BLACK}"/>'
    b += line(cx, cy + 51, cx, cy + 57, INK, 2.4) + mouth(cx, cy + 57, 1.5)
    b += whiskers(cx, cy + 46, 1.6, -1) + whiskers(cx, cy + 46, 1.6, 1)
    b += line(cx + 82, cy - 2, 470, 70, SUB, 1.3) + t(476, 66, "フェルトと同じ色の刺しゅう糸で", 18, INK, "start", False) + t(476, 90, "たてまつりで縫い付ける", 18, INK, "start")
    b += line(cx + 112, cy + 46, 470, 150, SUB, 1.3) + t(476, 146, "口・ヒゲは刺しゅう", 18, INK, "start") + t(476, 170, "（裏面のプリント線を目安に縫う）", 18, INK, "start", False)
    b += f'<rect x="466" y="200" width="430" height="168" rx="14" fill="#fffafb" stroke="{PINK}" stroke-width="2" stroke-dasharray="6 5"/>'
    for i, (dy, gap, mt) in enumerate([(0, 46, "w"), (4, 30, "smile"), (-14, 62, "he")]):
        fx, fy, k = 540 + i * 140, 300, .6
        top = fy - 45
        b += cat_ears(fx, fy, k, "#fff", inner=False, sw=2.6)
        b += f'<path d="{face_path(fx, fy, 120, 90)}" fill="#fff" stroke="{INK}" stroke-width="1.8"/>'
        for d in (-1, 1):
            b += f'<circle cx="{fx + d * gap / 2}" cy="{fy + dy}" r="5" fill="{BLACK}"/>'
        b += f'<path d="M{fx - 5} {fy + 10} h10 q0 5 -5 7 q-5 -2 -5 -7 Z" fill="{BLACK}"/>'
        if mt == "w":
            b += mouth(fx, fy + 19, .55)
        elif mt == "smile":
            b += f'<path d="M{fx - 10} {fy + 18} q10 12 20 0" fill="none" stroke="{INK}" stroke-width="1.6" stroke-linecap="round"/>'
        else:
            b += f'<path d="M{fx - 6} {fy + 24} l6 -5 l6 5" fill="none" stroke="{INK}" stroke-width="1.6" stroke-linecap="round"/>'
        b += whiskers(fx, fy + 14, .6, -1) + whiskers(fx, fy + 14, .6, 1)
    b += t(681, 362, "目や鼻の位置、口やヒゲで表情が変わる", 16, INK, bold=False)
    return svg(920, 380, b)


# ------------------------------------------------------------------ ③ 耳を縫い合わせる
def ear_sew():
    b = ""
    # 耳A：中表で重ねて縫う → 返す → ネコは耳の中を縫い付ける
    b += t(130, 30, "耳A：ブタ・ネコ", 22, INK)
    b += f'<path d="{ear_a_path(160, 230, 190, 170)}" fill="#fff" stroke="{INK}" stroke-width="2" transform="translate(10 -8)"/>'
    b += f'<path d="{ear_a_path(160, 230, 190, 170)}" fill="{URA}" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="M{160 - 74} 220 Q{160 - 54} 148 160 76 Q{160 + 54} 148 {160 + 74} 220" fill="none" stroke="{INK}" stroke-width="1.6" stroke-dasharray="6 4"/>'
    b += line(160 - 60, 226, 160 + 60, 226, "#ffffff", 3) + t(160, 256, "返し口は縫わない", 16, RED)
    b += badge(140, 170, "裏") + t(112, 176, "耳A", 18, INK, "end")
    b += line(168, 80, 214, 62, SUB, 1.2) + t(218, 66, "先の端に切り込み", 15, INK, "start", False)
    b += t(70, 300, "中表に重ね、でき上がり線を", 16, INK, "start", False) + t(70, 322, "ミシンで縫って、表に返す", 16, INK, "start", False)
    # ネコの耳の中
    b += f'<path d="M296 160 l26 0 l-8 -8 M322 160 l-8 8" stroke="{SUB}" stroke-width="2" fill="none"/>'
    b += f'<path d="{ear_a_path(410, 230, 170, 160)}" fill="#fff" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="M{410 - 46} 220 Q{410 - 30} 150 410 102 Q{410 + 30} 150 {410 + 46} 220 Z" fill="{FELT}" stroke="{INK}" stroke-width="1.6"/>'
    for i in range(10):
        tt = i / 9
        x = 410 - 46 + 46 * tt; y = 220 - 118 * tt
        b += line(x - 6, y + 1, x + 1, y - 1, PINKD, 1.4)
        x2 = 410 + 46 - 46 * tt
        b += line(x2 + 6, y + 1, x2 - 1, y - 1, PINKD, 1.4)
    b += t(410, 264, "ネコは耳の中（うすもも）を", 16, INK, bold=False) + t(410, 286, "たてまつり（ピンク）で付ける", 16, INK)
    # 耳B
    b += t(660, 34, "耳B：クマ", 22, INK)
    b += f'<path d="{ear_b_path(660, 220, 170, 150)}" fill="#fff" stroke="{INK}" stroke-width="2" transform="translate(10 -8)"/>'
    b += f'<path d="{ear_b_path(660, 220, 170, 150)}" fill="{URA}" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<path d="{ear_b_path(660, 214, 144, 130)}" fill="none" stroke="{INK}" stroke-width="1.6" stroke-dasharray="6 4"/>'
    b += line(660 - 60, 216, 660 + 60, 216, URA, 4) + line(660 - 60, 220, 660 + 60, 220, "#ffffff", 3) + t(660, 248, "返し口は縫わない", 16, RED)
    b += badge(640, 160, "裏") + t(612, 166, "耳B", 18, INK, "end")
    b += t(660, 300, "でき上がり線に沿ってミシン縫い", 16, INK, bold=False) + t(660, 322, "→ 表に返す", 16, INK, bold=False)
    return svg(920, 340, b)


def panda_ear():
    b = ""
    cx, by, w, h = 250, 238, 250, 200
    b += f'<path d="{ear_b_path(cx + 10, by, w, h)}" fill="#55505a" transform="translate(0 -10)"/>'
    b += f'<path d="{ear_b_path(cx, by, w, h)}" fill="{BLACK}"/>'
    # blanket stitch: a thread along the curved edge and short stitches into the felt (not the bottom)
    b += f'<path d="{ear_b_path(cx, by, w - 10, h - 8)}" fill="none" stroke="#d8d3da" stroke-width="1.8" clip-path="url(#nb)"/>'
    b += f'<defs><clipPath id="nb"><rect x="0" y="0" width="920" height="{by - 22}"/></clipPath></defs>'
    import re as _re
    for i in range(29):
        a = math.radians(196 - i * 212 / 28)
        x = cx + .47 * w * math.cos(a) * .96; y = by - .52 * h - .50 * h * math.sin(a) * .94
        if y > by - 26:
            continue
        b += line(x, y, x - 16 * math.cos(a), y + 16 * math.sin(a), "#d8d3da", 1.8)
    b += line(cx - .40 * w, by + 8, cx + .40 * w, by + 8, INK, 2) + line(cx - .40 * w, by, cx - .40 * w, by + 16, INK, 2) + line(cx + .40 * w, by, cx + .40 * w, by + 16, INK, 2)
    b += t(cx, by + 42, "この部分は縫わない", 18, RED)
    b += line(cx + 80, by - 170, 500, 70, SUB, 1.3) + t(506, 76, "ブランケットステッチ（黒）", 20, INK, "start")
    b += line(cx - 30, by - 100, 500, 150, SUB, 1.3) + t(506, 156, "カラーフェルト（黒）を2枚ずつ重ねる", 20, INK, "start", False)
    b += t(506, 226, "パンダの耳は2つ作る（4枚使う）", 20, INK, "start", False)
    return svg(920, 300, b)


def stuff():
    b = ""
    # leftover fleece pieces
    for i, (dx, dy) in enumerate([(0, 0), (14, 16)]):
        b += f'<rect x="{110 + dx}" y="{110 + dy}" width="120" height="90" rx="22" fill="#fff" stroke="{INK}" stroke-width="2" transform="rotate(-18 170 155)"/>'
    b += t(170, 260, "余ったフリース", 20, INK)
    b += f'<path d="M290 170 Q400 120 500 160" fill="none" stroke="{INK}" stroke-width="3"/>' + head(500, 160, math.radians(200), INK, 16)
    b += t(400, 112, "耳の中に入れる", 20, INK)
    b += f'<path d="{ear_a_path(680, 250, 230, 200)}" fill="#fff" stroke="{INK}" stroke-width="2.4"/>'
    b += f'<path d="M{680 - 80} 248 Q{680 - 40} 180 680 150 Q{680 + 40} 180 {680 + 80} 248" fill="#f3f1f4" stroke="{SUB}" stroke-width="1.6" stroke-dasharray="5 4"/>'
    b += t(680, 290, "はみ出さない程度に入れ、ふんわり厚みをもたせる", 18, INK)
    b += t(680, 314, "（ブタ以外）", 18, RED)
    return svg(920, 330, b)


# ------------------------------------------------------------------ ④ 耳をしつけ縫い
def _outline_point(cx, cy, w, h, x):
    """face_path の上側の曲線で、x の位置の点と接線の角度（度）。"""
    P0 = (cx - w / 2, cy + h * .15); P1 = (cx - w / 2, cy - h * .75); P2 = (cx + w / 2, cy - h * .75); P3 = (cx + w / 2, cy + h * .15)
    lo, hi = 0.0, 1.0
    for _ in range(60):
        tt = (lo + hi) / 2
        bx = (1 - tt) ** 3 * P0[0] + 3 * (1 - tt) ** 2 * tt * P1[0] + 3 * (1 - tt) * tt * tt * P2[0] + tt ** 3 * P3[0]
        lo, hi = (tt, hi) if bx < x else (lo, tt)
    tt = (lo + hi) / 2
    y = (1 - tt) ** 3 * P0[1] + 3 * (1 - tt) ** 2 * tt * P1[1] + 3 * (1 - tt) * tt * tt * P2[1] + tt ** 3 * P3[1]
    dx = 3 * (1 - tt) ** 2 * (P1[0] - P0[0]) + 6 * (1 - tt) * tt * (P2[0] - P1[0]) + 3 * tt * tt * (P3[0] - P2[0])
    dy = 3 * (1 - tt) ** 2 * (P1[1] - P0[1]) + 6 * (1 - tt) * tt * (P2[1] - P1[1]) + 3 * tt * tt * (P3[1] - P2[1])
    return y, math.degrees(math.atan2(dy, dx))


def baste():
    b = ""
    cx, cy, W, H = 290, 236, 400, 290
    b += f'<path d="{face_path(cx, cy, W, H)}" fill="#fff" stroke="{INK}" stroke-width="2.6"/>'
    b += f'<path d="{face_path(cx, cy + 6, W - 28, H - 22)}" fill="none" stroke="{SUB}" stroke-width="1.4" stroke-dasharray="6 5"/>'
    for d in (-1, 1):
        ex = cx + d * 118
        ey, ang = _outline_point(cx, cy, W, H, ex)
        # 耳：付け根（返し口）を顔の端にそろえ、先を顔の内側（下）へ向ける
        g = f'<g transform="translate({ex:.1f} {ey:.1f}) rotate({ang + 180:.1f})">'
        g += f'<path d="{ear_a_path(0, 0, 110, 118)}" fill="#fff" stroke="{INK}" stroke-width="2.2"/>'
        g += f'<path d="M-50 0 Q0 9 50 0 Q0 2 -50 0 Z" fill="{URA}" stroke="{INK}" stroke-width="1.2"/>'
        g += f'<path d="M-46 -9 Q0 -1 46 -9" fill="none" stroke="{BLUE}" stroke-width="2.4" stroke-dasharray="7 5"/>'
        b += g + '</g>'
    b += badge(cx + 30, cy + 110, "表") + t(cx - 2, cy + 116, "まえ", 18, INK, "end")
    b += line(cx + 132, cy - 132, 600, 52, SUB, 1.3) + t(606, 48, "しつけ縫い（でき上がり線より外側）", 19, BLUE, "start")
    b += t(606, 104, "耳は下向き（先を顔の内側）に置き、", 19, RED, "start")
    b += t(606, 130, "付け根（返し口）を顔の端にそろえる", 19, RED, "start")
    b += t(606, 182, "うしろと中表に縫って表に返すと、", 17, INK, "start", False)
    b += t(606, 206, "耳が外に出る", 17, INK, "start", False)
    b += t(606, 258, "ネコは耳の中（ピンク）を顔の表に", 17, INK, "start", False)
    b += t(606, 282, "向けて（下にして）重ねる", 17, INK, "start", False)
    b += t(606, 334, "耳つけ位置は、顔のまえの裏の", 17, INK, "start", False) + t(606, 358, "プリントを目印にする", 17, INK, "start", False)
    return svg(920, 400, b)


def back_hem():
    b = ""
    # cross-section of the three-fold hem (1cm then 1.5cm): base, folded layer 1.5cm, tucked raw edge 1cm
    k = 70; F = 330; y0 = 170; g = 11
    L = F - 1.5 * k
    b += line(40, y0, F, y0, INK, 5)
    b += f'<path d="M{F} {y0} A{g} {g} 0 0 0 {F} {y0 - 2 * g}" fill="none" stroke="{INK}" stroke-width="5"/>'
    b += line(F, y0 - 2 * g, L, y0 - 2 * g, INK, 5)
    b += f'<path d="M{L} {y0 - 2 * g} A{g / 2} {g / 2} 0 0 0 {L} {y0 - g}" fill="none" stroke="{INK}" stroke-width="5"/>'
    b += line(L, y0 - g, L + 1 * k, y0 - g, INK, 5)
    b += line(L + 0.2 * k, y0 - 2 * g - 26, L + 0.2 * k, y0 + 12, RED, 2, "4 3") + t(L + 0.2 * k, y0 - 2 * g - 32, "ミシン", 16, RED)
    b += hdim(L, F + g, y0 - 2 * g - 70, "1.5", INK, (y0 - 2 * g - 6, y0 - 2 * g - 6), 20)
    b += hdim(L, L + 1 * k, y0 + 50, "1", INK, (y0 - g + 4, y0 - g + 4), 20)
    b += t(F + g + 8, y0 - g + 6, "折り山", 15, SUB, "start", False)
    b += t(200, 280, "三つ折りの断面（単位：cm）", 18, SUB, bold=False)
    b += t(200, 304, "1cm折ってから、さらに1.5cm折る", 17, INK, bold=False)
    # the two back pieces
    def dome(cx, cy, w, h, flip=False):
        if not flip:
            return f"M{cx - w / 2} {cy} C{cx - w / 2} {cy - h * 1.3} {cx + w / 2} {cy - h * 1.3} {cx + w / 2} {cy} Z"
        return f"M{cx - w / 2} {cy} C{cx - w / 2} {cy + h * 1.0} {cx + w / 2} {cy + h * 1.0} {cx + w / 2} {cy} Z"
    b += f'<path d="{dome(560, 170, 260, 120)}" fill="{URA}" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<rect x="430" y="160" width="260" height="14" fill="#fff" stroke="{INK}" stroke-width="1.6"/>' + line(434, 166, 686, 166, RED, 1.6, "5 4")
    b += badge(560, 120, "裏") + t(530, 126, "うしろ（上）", 18, INK, "end")
    b += f'<path d="{dome(560, 230, 260, 70, True)}" fill="{URA}" stroke="{INK}" stroke-width="2.2"/>'
    b += f'<rect x="430" y="226" width="260" height="14" fill="#fff" stroke="{INK}" stroke-width="1.6"/>' + line(434, 232, 686, 232, RED, 1.6, "5 4")
    b += badge(560, 280, "裏") + t(530, 286, "うしろ（下）", 18, INK, "end")
    b += t(780, 172, "折り山", 16, SUB, "start", False) + line(694, 166, 774, 166, SUB, 1.2)
    b += t(560, 330, "ここが出し入れ口になる", 20, RED)
    return svg(920, 350, b)


# ------------------------------------------------------------------ ④ 中表に重ねて縫う
def sew_all():
    b = ""
    cx, cy, W, H = 320, 214, 440, 330
    fp = face_path(cx, cy, W, H)
    oy = cy + 22  # 出し入れ口（うしろ（上）と（下）の重なり）
    b += '<defs><clipPath id="up"><rect x="0" y="0" width="920" height="' + f'{oy + 10}' + '"/></clipPath><clipPath id="lo"><rect x="0" y="' + f'{oy - 8}' + '" width="920" height="400"/></clipPath></defs>'
    # まえ（表）：うしろと同じ形。少しずらして、下に重なっているのが見えるように
    b += f'<path d="{fp}" fill="#fff" stroke="{INK}" stroke-width="2.4" transform="translate(-16 -12)"/>'
    b += t(cx - W / 2 - 26, cy - 96, "まえ", 18, INK, "end") + badge(cx - W / 2 - 8, cy - 76, "表")
    # うしろ（下）（裏）→ その上に うしろ（上）（裏）
    b += f'<path d="{fp}" fill="{URA}" stroke="{INK}" stroke-width="2.2" clip-path="url(#lo)"/>'
    b += f'<path d="{fp}" fill="{URA}" stroke="{INK}" stroke-width="2.2" clip-path="url(#up)"/>'
    b += f'<rect x="{cx - W / 2 + 1}" y="{oy}" width="{W - 2}" height="10" fill="#fff" stroke="{INK}" stroke-width="1.6"/>'
    b += line(cx - W / 2 + 4, oy + 5, cx + W / 2 - 4, oy + 5, INK, 1.2, "4 3")
    # でき上がり線（ぬいしろ1cm）
    b += f'<path d="{face_path(cx, cy, W - 22, H - 22)}" fill="none" stroke="{RED}" stroke-width="1.8" stroke-dasharray="8 5"/>'
    b += badge(cx, cy - 54, "裏") + t(cx - 30, cy - 48, "うしろ（上）", 18, INK, "end")
    b += badge(cx, cy + 86, "裏") + t(cx - 30, cy + 92, "うしろ（下）", 18, INK, "end")
    top, bot = cy - H * .5, cy + H * .5
    for (x, y) in ((cx, top + 12), (cx - W / 2 + 6, cy - 14), (cx + W / 2 - 6, cy - 14), (cx, bot - 12)):
        b += f'<circle cx="{x}" cy="{y}" r="6" fill="{BLUE}"/>'
    b += line(cx + 6, top + 12, 610, 46, SUB, 1.3) + t(616, 42, "合いじるしを合わせる", 18, BLUE, "start")
    b += t(616, 96, "まえ・うしろ（上）（下）を中表にして重ね、", 17, INK, "start", False)
    b += t(616, 120, "でき上がり線（赤の点線）をミシン縫い", 17, INK, "start", False)
    b += t(616, 176, "うしろ（上）が上になるように重ねる", 18, INK, "start")
    b += line(cx + W / 2 - 2, oy + 5, 610, 250, SUB, 1.3) + t(616, 246, "上と下が重なる部分は", 18, INK, "start", False) + t(616, 272, "二度縫いする", 18, RED, "start")
    b += t(616, 330, "耳は、まえとうしろの間に", 17, INK, "start", False) + t(616, 354, "はさまる（耳の先を縫い込まない）", 17, INK, "start", False)
    return svg(920, 400, b)


# ------------------------------------------------------------------ ⑤ スナップ
def snap():
    b = ""
    cx, cy = 290, 220
    W = 440
    for d in (-1, 1):  # 表に返すと、耳は外に出ている
        ex = cx + d * 140
        ey, ang = _outline_point(cx, cy, W, 320, ex)
        b += f'<g transform="translate({ex:.1f} {ey + 6:.1f}) rotate({ang:.1f})"><path d="{ear_a_path(0, 0, 120, 110)}" fill="#fff" stroke="{INK}" stroke-width="2.2"/></g>'
    b += f'<path d="{face_path(cx, cy, W, 320)}" fill="#fff" stroke="{INK}" stroke-width="2.4"/>'
    yo = cy + 46
    b += f'<path d="M{cx - W / 2 + 8} {yo} Q{cx} {yo + 26} {cx + W / 2 - 8} {yo}" fill="none" stroke="{INK}" stroke-width="2"/>'
    b += f'<path d="M{cx - W / 2 + 8} {yo + 4} Q{cx} {yo + 40} {cx + W / 2 - 8} {yo + 4} Q{cx} {yo + 18} {cx - W / 2 + 8} {yo + 4} Z" fill="{URA}"/>'
    b += badge(cx, cy - 60, "表") + t(cx - 30, cy - 54, "うしろ（上）", 18, INK, "end")
    b += badge(cx, cy + 120, "表") + t(cx - 30, cy + 126, "うしろ（下）", 18, INK, "end")
    xl, xr = cx - W / 2 + 8, cx + W / 2 - 8
    sx1, sx2 = xl + 11 * 9, xr - 11 * 9  # 11cm (9px/cm)
    for x in (sx1, sx2):
        b += f'<circle cx="{x}" cy="{yo - 2}" r="7" fill="#fff" stroke="{INK}" stroke-width="2"/>'
        b += f'<circle cx="{x}" cy="{yo + 46}" r="7" fill="#fff" stroke="{INK}" stroke-width="2"/>'
    b += hdim(xl, sx1, yo - 34, "11", INK, (yo - 2, yo - 2), 18) + hdim(sx2, xr, yo - 34, "11", INK, (yo - 2, yo - 2), 18)
    b += line(sx2 + 6, yo + 50, 620, 330, SUB, 1.3) + t(626, 336, "凸型：うしろ（下）の裏面", 17, INK, "start")
    b += line(sx2 + 6, yo - 6, 620, 230, SUB, 1.3) + t(626, 236, "凹型：うしろ（上）の表面", 17, INK, "start")
    # zoom: 0.5cm from the fold
    zx, zy = 640, 40
    b += f'<rect x="{zx}" y="{zy}" width="250" height="150" rx="12" fill="#fff" stroke="{SUB}" stroke-width="1.6"/>'
    b += line(zx, zy + 46, zx + 250, zy + 46, INK, 2) + t(zx + 246, zy + 40, "折り山", 14, SUB, "end", False)
    b += f'<circle cx="{zx + 125}" cy="{zy + 76}" r="14" fill="#fff" stroke="{INK}" stroke-width="2"/><circle cx="{zx + 125}" cy="{zy + 76}" r="5" fill="{INK}"/>'
    b += vdim(zx + 60, zy + 46, zy + 62, "0.5", RED, (zx + 125, zx + 125), 16, side=-1)
    b += t(zx + 125, zy + 130, "折り山から0.5cm（スナップの端）", 15, INK, bold=False)
    b += t(765, 26, "表に返して付ける（単位：cm）", 16, INK)
    return svg(920, 400, b)


def pig_ears():
    b = ""
    b += animal("buta", 230, 220, 1.45)
    for d in (-1, 1):
        b += f'<path d="M{230 + d * 150} {120} Q{230 + d * 140} {50} {230 + d * 80} {86}" fill="none" stroke="{RED}" stroke-width="2.6"/>' + head(230 + d * 80, 86, math.atan2(50 - 86, d * 140 - d * 80), RED, 12)
    b += t(560, 120, "耳を前に折り曲げ、顔に縫い付ける", 20, INK, "start")
    b += t(560, 170, "縫い目が表に出ないよう、", 18, INK, "start", False) + t(560, 196, "耳の裏の先端近くを縫う", 18, RED, "start")
    return svg(920, 360, b)


# ------------------------------------------------------------------ 基礎縫い（スライド用の静止図）
def tatematsuri():
    b = ""
    b += f'<rect x="60" y="40" width="800" height="250" rx="8" fill="#fff" stroke="{SUB}" stroke-width="1.6"/>'
    b += f'<ellipse cx="420" cy="190" rx="230" ry="80" fill="{FELT}" stroke="{INK}" stroke-width="2"/>'
    for i in range(14):
        a = math.pi * (1.05 + i * 0.065)
        x = 420 + 230 * math.cos(a); y = 190 + 80 * math.sin(a)
        nx, ny = math.cos(a), math.sin(a) * 230 / 80
        L = math.hypot(nx, ny); nx, ny = nx / L, ny / L
        b += line(x - 8 * nx, y - 8 * ny, x + 10 * nx, y + 10 * ny, PINKD, 3)
    b += t(460, 330, "縫い目は布の端と直角になる（たてまつり）", 20, INK)
    return svg(920, 350, b)


def snap_steps():
    b = ""
    labels = ["布の表をすくう", "穴に糸を通し\n1針すくう", "②の糸の輪に\n針を通す", "1つの穴に\n2〜3回通す", "玉どめして\nスナップの下へ"]
    for i, lab in enumerate(labels):
        cx = 92 + i * 184; cy = 130
        b += f'<circle cx="{cx}" cy="{cy}" r="46" fill="#e6e6ea" stroke="{INK}" stroke-width="2"/><circle cx="{cx}" cy="{cy}" r="12" fill="#fff" stroke="{INK}" stroke-width="1.6"/>'
        for a in range(4):
            r = math.radians(a * 90)
            b += f'<circle cx="{cx + 30 * math.cos(r):.1f}" cy="{cy + 30 * math.sin(r):.1f}" r="7" fill="#fff" stroke="{INK}" stroke-width="1.6"/>'
        if i >= 3:
            for a in range(4 if i == 4 else 1):
                r = math.radians(a * 90)
                for k in (-4, 0, 4):
                    px, py = cx + 30 * math.cos(r), cy + 30 * math.sin(r)
                    b += line(px + k * math.sin(r) - 8 * math.cos(r), py - k * math.cos(r) - 8 * math.sin(r), px + k * math.sin(r) + 14 * math.cos(r), py - k * math.cos(r) + 14 * math.sin(r), RED, 2)
        if i in (1, 2):
            b += f'<path d="M{cx + 28} {cy} q30 -10 40 18" fill="none" stroke="{RED}" stroke-width="2"/>'
            if i == 2:
                b += f'<ellipse cx="{cx + 58}" cy="{cy + 26}" rx="10" ry="6" fill="none" stroke="{RED}" stroke-width="2"/>'
        if i == 0:
            b += f'<path d="M{cx - 60} {cy + 60} q20 -20 40 0" fill="none" stroke="{RED}" stroke-width="2.4"/>'
        b += t(cx, 40, "①②③④⑤"[i], 24, PINKD)
        for j, s in enumerate(lab.split("\n")):
            b += t(cx, 220 + j * 24, s, 17, INK, bold=False)
        if i < 4:
            b += f'<path d="M{cx + 70} {cy} l18 0 l-6 -6 M{cx + 88} {cy} l-6 6" stroke="{SUB}" stroke-width="2" fill="none"/>'
    b += t(460, 292, "凸型を先に上側（重ねたとき外になる、うしろ（下）の裏）、凹型を下側（うしろ（上）の表）に付ける", 17, INK)
    b += t(460, 320, "表側に縫い目が出ないように、布の表面だけをすくう", 17, RED)
    return svg(920, 340, b)


if __name__ == "__main__":
    out = {"animals": animals(), "iron": iron(), "cut_ears": cut_ears(), "felt_parts": felt_parts(), "face_sew": face_sew(),
           "ear_sew": ear_sew(), "panda_ear": panda_ear(), "stuff": stuff(), "baste": baste(), "back_hem": back_hem(),
           "sew_all": sew_all(), "snap": snap(), "pig_ears": pig_ears(), "tatematsuri": tatematsuri(), "snap_steps": snap_steps()}
    for k, v in out.items():
        open(f"src/{k}.svg", "w").write(v)
    print("ok", len(out))
