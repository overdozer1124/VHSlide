#!/usr/bin/env python3
"""ほっこりTheぶ〜トン の図（src/*.svg）。説明書（作り方説明書 p.1〜4）の内容を、単純な形でかき直したもの。
寸法（cm）は説明書に書かれているものだけを入れる。"""
import os

os.makedirs("src", exist_ok=True)
FONT = 'font-family="IPAPGothic, sans-serif"'
INK, SUB = "#3f3a44", "#7a7078"
PINK, PINKS = "#d97a8c", "#fde9ee"
GREEN, GREENS = "#5f9e52", "#ebf5e6"
FLEECE, FLEECE_D = "#ffffff", "#e9e1e6"
FELT_K, FELT_P = "#3b3338", "#f6c2cc"
BEAR = "#d9c3a5"


def svg(name, w, h, body):
    open(f"src/{name}.svg", "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
        f'<rect width="{w}" height="{h}" fill="#ffffff"/>{body}</svg>')


def t(x, y, s, size=22, fill=INK, anchor="middle", weight="normal"):
    return f'<text x="{x}" y="{y}" {FONT} font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def face(cx, cy, s, kind, label=True):
    """完成形の顔（説明書p.4の4種）。s=大きさの倍率（顔の幅 約200*s）。"""
    w, h = 200 * s, 150 * s
    base = BEAR if kind == "クマ" else FLEECE
    out = []
    # 耳
    if kind == "ネコ":
        for sx in (-1, 1):
            x0 = cx + sx * 60 * s
            out.append(f'<path d="M{x0 - sx*38*s},{cy - 48*s} L{x0 + sx*8*s},{cy - 110*s} L{x0 + sx*30*s},{cy - 58*s} Z" fill="{base}" stroke="{INK}" stroke-width="3"/>')
            out.append(f'<path d="M{x0 - sx*22*s},{cy - 56*s} L{x0 + sx*6*s},{cy - 96*s} L{x0 + sx*18*s},{cy - 62*s} Z" fill="{FELT_P}"/>')
    elif kind == "パンダ":
        for sx in (-1, 1):
            out.append(f'<circle cx="{cx + sx*68*s}" cy="{cy - 62*s}" r="{30*s}" fill="{FELT_K}"/>')
    elif kind == "クマ":
        for sx in (-1, 1):
            out.append(f'<circle cx="{cx + sx*68*s}" cy="{cy - 60*s}" r="{30*s}" fill="{base}" stroke="{INK}" stroke-width="3"/>')
    out.append(f'<path d="M{cx - w/2},{cy + 40*s} C{cx - w/2},{cy - 95*s} {cx + w/2},{cy - 95*s} {cx + w/2},{cy + 40*s} '
               f'C{cx + w/2},{cy + h*0.62} {cx - w/2},{cy + h*0.62} {cx - w/2},{cy + 40*s} Z" fill="{base}" stroke="{INK}" stroke-width="3"/>')
    if kind == "ブタ":  # 折り曲げた耳
        for sx in (-1, 1):
            x0 = cx + sx * 62 * s
            out.append(f'<path d="M{x0 - 26*s},{cy - 62*s} L{x0 + 26*s},{cy - 62*s} L{x0 + sx*20*s},{cy - 26*s} Z" fill="{base}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>')
    ey = cy + 4 * s
    if kind == "パンダ":
        for sx in (-1, 1):
            out.append(f'<ellipse cx="{cx + sx*40*s}" cy="{ey}" rx="{20*s}" ry="{15*s}" fill="{FELT_K}" transform="rotate({-sx*20} {cx + sx*40*s} {ey})"/>')
            out.append(f'<circle cx="{cx + sx*40*s}" cy="{ey - 2*s}" r="{4*s}" fill="#fff"/>')
    else:
        for sx in (-1, 1):
            out.append(f'<circle cx="{cx + sx*42*s}" cy="{ey}" r="{9*s}" fill="{FELT_K}"/>')
    if kind == "ブタ":
        out.append(f'<ellipse cx="{cx}" cy="{cy + 32*s}" rx="{30*s}" ry="{21*s}" fill="{FELT_P}" stroke="{INK}" stroke-width="2"/>')
        for sx in (-1, 1):
            out.append(f'<ellipse cx="{cx + sx*10*s}" cy="{cy + 32*s}" rx="{5*s}" ry="{10*s}" fill="{base}" stroke="{INK}" stroke-width="1.5"/>')
    else:
        out.append(f'<ellipse cx="{cx}" cy="{cy + 22*s}" rx="{9*s}" ry="{6*s}" fill="{FELT_K}"/>')
        out.append(f'<path d="M{cx - 14*s},{cy + 34*s} Q{cx - 7*s},{cy + 42*s} {cx},{cy + 30*s} Q{cx + 7*s},{cy + 42*s} {cx + 14*s},{cy + 34*s}" fill="none" stroke="{INK}" stroke-width="2.5"/>')
    if kind in ("パンダ", "クマ"):
        for sx in (-1, 1):
            out.append(f'<ellipse cx="{cx + sx*68*s}" cy="{cy + 30*s}" rx="{20*s}" ry="{14*s}" fill="{FELT_P}"/>')
    if kind == "ネコ":
        for sx in (-1, 1):
            for dy in (-6, 4):
                out.append(f'<path d="M{cx + sx*60*s},{cy + (26+dy)*s} l{sx*28*s},{dy*0.4*s}" stroke="{INK}" stroke-width="2"/>')
    if label:
        out.append(t(cx, cy + h * 0.62 + 34, kind, 26, INK, weight="bold"))
    return "".join(out)


# 完成形（p.4）
svg("done", 900, 330, "".join(face(115 + i * 223, 150, 0.85, k) for i, k in enumerate(["ブタ", "ネコ", "パンダ", "クマ"])))

# 1 接着芯を貼る（p.1）
svg("fuse", 900, 330,
    f'<rect x="60" y="150" width="520" height="130" fill="{FLEECE}" stroke="{INK}" stroke-width="3"/>'
    f'<rect x="84" y="126" width="520" height="130" fill="#f7f3e8" stroke="{SUB}" stroke-width="2" stroke-dasharray="8 6"/>'
    + t(130, 305, "フリース", 22, INK, "start")
    + t(90, 112, "型紙プリント接着芯（のりがついた面＝ザラザラした面を下に）", 21, INK, "start")
    + f'<path d="M420,190 h170 q50,0 50,40 v20 h-260 z" fill="{PINK}" stroke="{INK}" stroke-width="3"/>'
    f'<path d="M470,190 q20,-40 70,-40 h40" fill="none" stroke="{INK}" stroke-width="10" stroke-linecap="round"/>'
    + f'<rect x="650" y="110" width="230" height="150" rx="16" fill="{PINKS}" stroke="{PINK}" stroke-width="3"/>'
    + t(765, 160, "アイロン", 26, PINK, weight="bold") + t(765, 200, "低温", 30, INK, weight="bold") + t(765, 240, "スチームなし", 30, INK, weight="bold"))

# 1 耳の裁断（p.1）
def earA(x, y, s=1, fill=FLEECE):
    return f'<path d="M{x},{y + 90*s} Q{x + 10*s},{y + 10*s} {x + 60*s},{y} Q{x + 110*s},{y + 10*s} {x + 120*s},{y + 90*s} Z" fill="{fill}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'


def earB(x, y, s=1, fill=FLEECE):
    return f'<path d="M{x},{y + 90*s} C{x - 5*s},{y - 10*s} {x + 125*s},{y - 10*s} {x + 120*s},{y + 90*s} Z" fill="{fill}" stroke="{INK}" stroke-width="3"/>'


svg("mimi", 900, 330,
    t(225, 50, "耳A：ブタ・ネコ", 26, PINK, weight="bold") + earA(90, 90) + earA(240, 90) + t(225, 230, "× 4枚", 34, INK, weight="bold")
    + t(225, 290, "2枚ずつ使う（左右の耳）", 20, SUB)
    + t(675, 50, "耳B：クマ", 26, GREEN, weight="bold") + earB(540, 90) + earB(690, 90) + t(675, 230, "× 4枚", 34, INK, weight="bold")
    + t(675, 290, "パンダの耳はフェルト（ここでは裁断しない）", 20, SUB)
    + '<line x1="450" y1="40" x2="450" y2="300" stroke="#f3c9d2" stroke-width="3" stroke-dasharray="6 6"/>')

# 2 たてまつり（p.2・p.4）
st = "".join(f'<line x1="{320 + 92*__import__("math").cos(a)}" y1="{180 + 62*__import__("math").sin(a)}" '
             f'x2="{320 + 108*__import__("math").cos(a)}" y2="{180 + 74*__import__("math").sin(a)}" stroke="{INK}" stroke-width="3"/>'
             for a in [i * 0.42 for i in range(15)])
svg("tatematsuri", 900, 330,
    f'<rect x="40" y="40" width="560" height="270" fill="{FLEECE}" stroke="{SUB}" stroke-width="2"/>'
    f'<ellipse cx="320" cy="180" rx="100" ry="68" fill="{FELT_P}" stroke="{INK}" stroke-width="2"/>' + st
    + t(320, 186, "フェルト", 24, INK) + t(50, 30, "顔のまえ（表）", 20, SUB, "start")
    + t(630, 110, "縫い目は、布の端と", 26, INK, "start") + t(630, 145, "直角になる", 26, PINK, "start", "bold")
    + t(630, 215, "フェルトと同じ色の", 26, INK, "start") + t(630, 250, "刺しゅう糸で縫い付ける", 26, INK, "start"))

# 3 耳を作る（p.2）
svg("earsew", 900, 330,
    t(150, 36, "耳A：ブタ・ネコ", 24, PINK, weight="bold") + earA(70, 70, 1.35, "#efe7ec")
    + f'<path d="M84,188 Q96,92 151,82 Q205,92 218,188" fill="none" stroke="{PINK}" stroke-width="3" stroke-dasharray="7 5"/>'
    + t(152, 225, "返し口は縫わない", 20, INK) + t(152, 255, "先の端に切り込み", 20, INK) + t(152, 290, "ぬいしろ 1", 20, SUB)
    + t(450, 36, "耳B：クマ", 24, GREEN, weight="bold") + earB(370, 70, 1.35, "#efe7ec")
    + f'<path d="M384,188 C380,82 522,82 517,188" fill="none" stroke="{GREEN}" stroke-width="3" stroke-dasharray="7 5"/>'
    + t(452, 225, "返し口は縫わない", 20, INK) + t(452, 255, "でき上がり線をミシン縫い", 20, INK) + t(452, 290, "ぬいしろ 1", 20, SUB)
    + t(750, 36, "パンダ", 24, INK, weight="bold")
    + f'<path d="M675,190 A75,95 0 0 1 825,190 Z" fill="{FELT_K}"/>'
    + "".join(f'<line x1="{750 + 75*__import__("math").cos(a)}" y1="{190 - 95*__import__("math").sin(a)}" x2="{750 + 61*__import__("math").cos(a)}" y2="{190 - 78*__import__("math").sin(a)}" stroke="#ffffff" stroke-width="3"/>' for a in [0.12 + k*0.208 for k in range(15)])
    + f'<path d="M689,190 A61,78 0 0 1 811,190" fill="none" stroke="#ffffff" stroke-width="2"/>'
    + f'<line x1="675" y1="205" x2="825" y2="205" stroke="{PINK}" stroke-width="4"/>'
    + t(750, 235, "下は縫わない", 20, PINK, weight="bold") + t(750, 265, "2枚重ねて", 20, INK) + t(750, 292, "ブランケットステッチ（黒）", 20, INK))

# 4 耳のしつけ縫い（p.2）
svg("shitsuke", 900, 330,
    face(330, 175, 1.15, "ネコ", False)
    + f'<path d="M226,122 Q330,70 434,122" fill="none" stroke="{PINK}" stroke-width="3" stroke-dasharray="8 6"/>'
    + t(620, 110, "耳つけ位置を目印に、", 24, INK, "start") + t(620, 145, "まえ（表面）にしつけ縫い", 24, INK, "start")
    + t(620, 200, "でき上がり線より", 24, INK, "start") + t(620, 235, "外側を縫う", 24, PINK, "start", "bold"))

# 4 うしろ（上）（下）のぬいしろを折る（p.2）
svg("ushiro", 900, 330,
    f'<path d="M60,250 C60,40 400,40 400,250 Z" fill="#efe7ec" stroke="{INK}" stroke-width="3"/>'
    f'<rect x="60" y="226" width="340" height="24" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'
    f'<line x1="60" y1="238" x2="400" y2="238" stroke="{PINK}" stroke-width="2.5" stroke-dasharray="7 5"/>'
    + t(230, 170, "うしろ（上）裏", 24, INK) + t(110, 292, "1.5", 26, INK, weight="bold") + t(230, 292, "折る", 22, SUB) + t(350, 292, "1", 26, INK, weight="bold")
    + f'<path d="M500,110 h340 C840,240 500,240 500,110 Z" fill="#efe7ec" stroke="{INK}" stroke-width="3"/>'
    f'<rect x="500" y="110" width="340" height="24" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'
    f'<line x1="500" y1="122" x2="840" y2="122" stroke="{PINK}" stroke-width="2.5" stroke-dasharray="7 5"/>'
    + t(670, 190, "うしろ（下）裏", 24, INK) + t(560, 96, "1", 26, INK, weight="bold") + t(670, 96, "折る", 22, SUB) + t(780, 96, "1.5", 26, INK, weight="bold")
    + t(450, 30, "ぬいしろ部分を折って、ミシン縫い（ここが出し入れ口になる）", 22, INK) + t(670, 290, "数字は説明書p.2の図のとおり（cm）", 18, SUB))

# 4 中表に重ねて縫う（p.3）
svg("kasane", 900, 330,
    f'<path d="M190,300 C120,300 110,60 450,50 C790,60 780,300 710,300 Z" fill="{FLEECE}" stroke="{INK}" stroke-width="3"/>'
    f'<path d="M200,210 C200,40 700,40 700,210 Z" fill="#efe7ec" stroke="{INK}" stroke-width="2.5" opacity=".95"/>'
    f'<path d="M210,180 h480 C690,300 210,300 210,180 Z" fill="#e4d9df" stroke="{INK}" stroke-width="2.5"/>'
    f'<rect x="200" y="180" width="500" height="30" fill="#d6c6cf" opacity=".8"/>'
    + t(450, 130, "うしろ（上）裏", 24, INK) + t(450, 260, "うしろ（下）裏", 24, INK)
    + t(160, 70, "まえ（表）", 20, SUB)
    + f'<line x1="450" y1="64" x2="450" y2="80" stroke="{PINK}" stroke-width="4"/>' + t(450, 100, "合いじるし", 18, PINK)
    + t(760, 190, "上と下が重なる", 20, PINK, "start", "bold") + t(760, 218, "部分は二度縫い", 20, PINK, "start", "bold")
    + t(450, 30, "裏から見て、うしろ（上）が上になるように重ねる", 22, INK))

# 5 スナップの位置（p.3）
svg("snap", 900, 330,
    f'<path d="M150,300 C80,300 80,60 450,40 C820,60 820,300 750,300 Z" fill="{FLEECE}" stroke="{INK}" stroke-width="3"/>'
    f'<path d="M128,190 Q450,150 772,190 Q450,232 128,190 Z" fill="#ddd2d8" stroke="{INK}" stroke-width="2"/>'
    + f'<circle cx="330" cy="164" r="11" fill="#fff" stroke="{INK}" stroke-width="3"/><circle cx="570" cy="164" r="11" fill="#fff" stroke="{INK}" stroke-width="3"/>'
    + f'<circle cx="330" cy="220" r="11" fill="{SUB}" stroke="{INK}" stroke-width="3"/><circle cx="570" cy="220" r="11" fill="{SUB}" stroke="{INK}" stroke-width="3"/>'
    + f'<line x1="128" y1="140" x2="330" y2="140" stroke="{PINK}" stroke-width="2.5"/><line x1="570" y1="140" x2="772" y2="140" stroke="{PINK}" stroke-width="2.5"/>'
    + t(229, 130, "11", 26, PINK, weight="bold") + t(671, 130, "11", 26, PINK, weight="bold")
    + t(450, 100, "うしろ（上）の表面：スナップ（凹型）", 22, INK) + t(450, 275, "うしろ（下）の裏面：スナップ（凸型）", 22, INK)
    + t(450, 318, "端から 0.5 の位置（単位：cm）", 18, SUB))

# 5 ブタの耳（p.3）
svg("buta", 900, 330,
    face(300, 185, 1.2, "ブタ", False)
    + f'<path d="M225,95 q-10,-30 20,-34" fill="none" stroke="{PINK}" stroke-width="4" marker-end="url(#a)"/>'
    + f'<path d="M375,95 q10,-30 -20,-34" fill="none" stroke="{PINK}" stroke-width="4"/>'
    + t(560, 110, "耳を折り曲げて、顔に縫い付ける", 24, INK, "start") + t(560, 170, "縫い目が表に出ないよう、", 24, INK, "start")
    + t(560, 205, "耳の裏の先端近くを縫う", 24, PINK, "start", "bold"))
print("ok")
