#!/usr/bin/env python3
"""バランスの良い献立作り：描き下ろしの図（src/*.svg）"""
import math
F = 'font-family="IPAPGothic, sans-serif"'
INK = '#5a3a22'; RED = '#d94a32'; GREEN = '#3f8f3a'; ORA = '#f28c28'; YEL = '#f2c14e'; CREAM = '#fffaf0'


def svg(w, h, b, bg="#ffffff"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" {F}>\n<rect width="{w}" height="{h}" fill="{bg}"/>\n{b}</svg>\n'


def t(x, y, s, fs=20, col=INK, anchor="middle", bold=True):
    return f'<text x="{x}" y="{y}" font-size="{fs}" fill="{col}" text-anchor="{anchor}"{" font-weight=\"700\"" if bold else ""}>{s}</text>'


# ---- dish parts (centred at cx, cy; about 120 wide) ----
def plate(cx, cy, rx=62, ry=34, fill="#ffffff"):
    return (f'<ellipse cx="{cx}" cy="{cy + 6}" rx="{rx + 4}" ry="{ry + 4}" fill="#e7dccb"/>'
            f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="#c9b9a2" stroke-width="2.5"/>'
            f'<ellipse cx="{cx}" cy="{cy}" rx="{rx * 0.72}" ry="{ry * 0.68}" fill="none" stroke="#eee4d4" stroke-width="2"/>')


def bowl(cx, cy, r=46, body="#ffffff", rim="#c9b9a2", top="#ffffff"):
    return (f'<path d="M{cx - r} {cy} Q{cx - r * 0.9} {cy + r * 0.95} {cx} {cy + r * 0.95} Q{cx + r * 0.9} {cy + r * 0.95} {cx + r} {cy} Z" fill="{body}" stroke="{rim}" stroke-width="2.5"/>'
            f'<ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r * 0.32}" fill="{top}" stroke="{rim}" stroke-width="2.5"/>')


def rice(cx, cy, r=44):
    g = bowl(cx, cy, r, body="#f3ece0", top="#ffffff")
    g += f'<path d="M{cx - r * 0.9} {cy} Q{cx} {cy - r * 0.75} {cx + r * 0.9} {cy} Z" fill="#ffffff" stroke="#e1d8c8" stroke-width="2"/>'
    for i in range(7):
        g += f'<ellipse cx="{cx - r * 0.5 + i * r * 0.17}" cy="{cy - r * 0.12 - (i % 2) * 6}" rx="4" ry="2.2" fill="#eee6d6"/>'
    return g


def miso(cx, cy, r=44, soup="#c98a4a", extras=True):
    g = bowl(cx, cy, r, body="#8a3a2a", rim="#5a2a1e", top=soup)
    if extras:
        g += f'<rect x="{cx - 16}" y="{cy - 6}" width="11" height="9" rx="2" fill="#fff6e8"/><rect x="{cx + 6}" y="{cy - 3}" width="11" height="9" rx="2" fill="#fff6e8"/>'
        g += f'<path d="M{cx - 30} {cy - 2} q8 -6 16 0 M{cx + 14} {cy - 8} q8 -6 16 0" stroke="#2f6b3a" stroke-width="4" fill="none"/>'
    return g


def cup(cx, cy, fill, h=70, w=44):
    return (f'<path d="M{cx - w / 2} {cy - h / 2} L{cx - w / 2 + 5} {cy + h / 2} H{cx + w / 2 - 5} L{cx + w / 2} {cy - h / 2} Z" fill="#eef6fb" stroke="#9cb8c8" stroke-width="2.5"/>'
            f'<path d="M{cx - w / 2 + 3} {cy - h / 2 + 12} L{cx - w / 2 + 6} {cy + h / 2 - 3} H{cx + w / 2 - 6} L{cx + w / 2 - 3} {cy - h / 2 + 12} Z" fill="{fill}"/>')


def blob(cx, cy, rx, ry, fill, stroke="#7a4a22"):
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="2"/>'


def leaves(cx, cy, n, col="#6db24e", spread=40):
    g = ''
    for i in range(n):
        a = i * 2.4
        x, y = cx + math.cos(a) * spread * (0.3 + (i % 3) * 0.3), cy + math.sin(a) * spread * 0.4
        g += f'<path d="M{x - 12:.0f} {y:.0f} Q{x:.0f} {y - 16:.0f} {x + 12:.0f} {y:.0f} Q{x:.0f} {y + 10:.0f} {x - 12:.0f} {y:.0f} Z" fill="{col}" stroke="#3f7a30" stroke-width="1.5"/>'
    return g


# ---- named dishes ----
def d_tonkatsu(cx, cy):
    g = plate(cx, cy) + leaves(cx - 28, cy - 4, 5, "#a8d67a", 26)
    for i in range(4):
        g += f'<rect x="{cx - 6 + i * 13}" y="{cy - 22}" width="12" height="36" rx="3" fill="#d9993e" stroke="#9a6224" stroke-width="2" transform="rotate(12 {cx} {cy})"/>'
    return g


def d_salmon(cx, cy):
    g = plate(cx, cy) + f'<path d="M{cx - 40} {cy + 4} Q{cx - 10} {cy - 30} {cx + 36} {cy - 6} Q{cx + 20} {cy + 18} {cx - 40} {cy + 4} Z" fill="#f29a6c" stroke="#b8572e" stroke-width="2"/>'
    g += f'<path d="M{cx - 20} {cy - 2} q14 -8 28 -2 M{cx - 12} {cy + 6} q14 -8 28 -2" stroke="#ffd2b8" stroke-width="2.5" fill="none"/>'
    g += f'<path d="M{cx + 36} {cy - 6} q10 6 6 14" stroke="#f2c14e" stroke-width="6" fill="none"/>'
    return g


def d_hamburg(cx, cy):
    return plate(cx, cy) + blob(cx, cy - 2, 34, 20, "#8a4a26", "#5a2a12") + f'<path d="M{cx - 26} {cy - 8} Q{cx} {cy - 22} {cx + 26} {cy - 8} Q{cx} {cy + 2} {cx - 26} {cy - 8} Z" fill="#6a2a12"/>' + blob(cx + 38, cy + 8, 9, 6, ORA)


def d_karaage(cx, cy):
    g = plate(cx, cy) + leaves(cx + 28, cy, 4, "#a8d67a", 22)
    for dx, dy in [(-26, -4), (-6, -10), (-14, 10), (8, 6)]:
        g += f'<path d="M{cx + dx - 14} {cy + dy} q2 -14 14 -12 q14 0 14 12 q-2 12 -14 12 q-12 0 -14 -12 Z" fill="#c87a30" stroke="#8a4a1a" stroke-width="2"/>'
    return g


def d_egg(cx, cy):
    g = plate(cx, cy)
    for dx, dy in [(-20, -6), (0, -10), (18, -4), (-10, 8), (12, 8)]:
        g += blob(cx + dx, cy + dy, 14, 9, "#ffd84a", "#d9a020")
    return g + blob(cx + 40, cy + 4, 8, 7, RED, "#a02a1a")


def d_mabo(cx, cy):
    g = plate(cx, cy, fill="#f7efe4") + blob(cx, cy, 44, 22, "#b8462a", "#8a2a1a")
    for dx, dy in [(-20, -4), (2, -8), (18, 4), (-6, 8)]:
        g += f'<rect x="{cx + dx - 8}" y="{cy + dy - 7}" width="16" height="14" rx="3" fill="#fff6e4" stroke="#e8d8b8" stroke-width="1.5"/>'
    return g + f'<path d="M{cx - 30} {cy - 10} l6 -4 M{cx + 26} {cy - 6} l6 -4" stroke="#4f9a3d" stroke-width="4"/>'


def d_roll(cx, cy):
    g = plate(cx, cy)
    for dx in (-20, 20):
        g += f'<ellipse cx="{cx + dx}" cy="{cy - 6}" rx="24" ry="17" fill="#d9a050" stroke="#9a6224" stroke-width="2"/><path d="M{cx + dx - 14} {cy - 12} q14 -6 28 0" stroke="#f0c888" stroke-width="3" fill="none"/>'
    return g


def d_noodle(cx, cy, soup="#c98a4a", topping="ramen"):
    g = bowl(cx, cy, 50, body="#d94a32" if topping == "ramen" else "#3f5a7a", rim="#7a2a1a", top=soup)
    for i in range(4):
        g += f'<path d="M{cx - 36 + i * 4} {cy - 4 + i * 3} q18 -10 36 0 t34 0" stroke="#f6dc8a" stroke-width="3.5" fill="none"/>'
    if topping == "ramen":
        g += f'<circle cx="{cx + 22}" cy="{cy - 4}" r="9" fill="#f7e2c8" stroke="#b87a4a" stroke-width="2"/><path d="M{cx - 28} {cy - 8} l12 4" stroke="#3f8f3a" stroke-width="5"/>'
    else:
        g += f'<path d="M{cx - 6} {cy - 8} l14 2 M{cx + 14} {cy - 4} l10 -6" stroke="#3f8f3a" stroke-width="5"/>'
    return g


def d_toast(cx, cy):
    return plate(cx, cy) + f'<path d="M{cx - 30} {cy + 12} V{cy - 20} Q{cx - 30} {cy - 34} {cx - 14} {cy - 34} Q{cx} {cy - 40} {cx + 14} {cy - 34} Q{cx + 30} {cy - 34} {cx + 30} {cy - 20} V{cy + 12} Z" fill="#e0a54a" stroke="#9a6224" stroke-width="2.5"/><rect x="{cx - 22}" y="{cy - 24}" width="44" height="30" rx="5" fill="#f4cf86"/><rect x="{cx - 8}" y="{cy - 14}" width="16" height="10" fill="#fff3a8"/>'


def d_salad(cx, cy):
    g = plate(cx, cy) + leaves(cx, cy - 4, 9, "#7cc35a", 40)
    return g + blob(cx - 14, cy - 8, 8, 8, RED, "#a02a1a") + blob(cx + 18, cy + 2, 8, 8, RED, "#a02a1a") + f'<path d="M{cx - 4} {cy + 4} l18 -4" stroke="#fff4d0" stroke-width="5"/>'


def d_gomaae(cx, cy):
    g = bowl(cx, cy, 40, body="#3a4a6a", rim="#2a3450", top="#f3ede0")
    for i in range(6):
        g += f'<path d="M{cx - 24 + i * 9} {cy + 4} q2 -16 4 -20" stroke="#2f7a2a" stroke-width="5" stroke-linecap="round"/>'
    for i in range(10):
        g += f'<circle cx="{cx - 20 + (i * 7) % 40}" cy="{cy - 8 + (i * 5) % 12}" r="1.6" fill="#e8d8a8"/>'
    return g


def d_hijiki(cx, cy):
    g = bowl(cx, cy, 40, body="#f3ede0", top="#f3ede0")
    for i in range(14):
        g += f'<path d="M{cx - 26 + (i * 13) % 52} {cy - 6 + (i * 7) % 12} l{8 + i % 5} {-3 + i % 6}" stroke="#2a2420" stroke-width="3" stroke-linecap="round"/>'
    return g + f'<path d="M{cx - 10} {cy - 4} l6 2 M{cx + 12} {cy + 2} l6 -2" stroke="{ORA}" stroke-width="4"/>'


def d_potato(cx, cy):
    g = plate(cx, cy) + blob(cx, cy - 6, 34, 20, "#f7eec8", "#d8c890")
    return g + f'<rect x="{cx - 10}" y="{cy - 12}" width="8" height="6" fill="{ORA}"/><rect x="{cx + 8}" y="{cy - 4}" width="8" height="6" fill="#7cc35a"/><circle cx="{cx - 18}" cy="{cy - 2}" r="4" fill="#d8b0b0"/>'


def d_kabocha(cx, cy):
    g = bowl(cx, cy, 40, body="#6a4a3a", rim="#4a2a1a", top="#e8dcc8")
    for dx, dy in [(-16, -6), (6, -10), (14, 4), (-6, 4)]:
        g += f'<path d="M{cx + dx - 12} {cy + dy + 6} Q{cx + dx - 12} {cy + dy - 10} {cx + dx} {cy + dy - 10} Q{cx + dx + 12} {cy + dy - 10} {cx + dx + 12} {cy + dy + 6} Z" fill="#f2a93b" stroke="#2f6b3a" stroke-width="3"/>'
    return g


def d_corn(cx, cy):
    g = bowl(cx, cy, 42, body="#ffffff", rim="#c9b9a2", top="#f6dc6a")
    return g + ''.join(f'<circle cx="{cx - 14 + i * 10}" cy="{cy - 2 + (i % 2) * 4}" r="3" fill="#f2b630"/>' for i in range(4)) + f'<path d="M{cx + 8} {cy - 6} l6 -2" stroke="#3f8f3a" stroke-width="3"/>'


def d_sumashi(cx, cy):
    g = bowl(cx, cy, 42, body="#2a2a2a", rim="#1a1a1a", top="#f4e6b8")
    return g + blob(cx - 6, cy, 10, 5, "#fff", "#e8d8c8") + f'<path d="M{cx + 6} {cy - 4} q6 -6 12 0" stroke="#3f8f3a" stroke-width="3" fill="none"/>'


def d_vegsoup(cx, cy):
    g = bowl(cx, cy, 42, body="#ffffff", rim="#c9b9a2", top="#e8824a")
    return g + ''.join(f'<rect x="{cx - 18 + i * 10}" y="{cy - 5 + (i % 2) * 3}" width="7" height="6" fill="{c}"/>' for i, c in enumerate(["#7cc35a", "#f6dc8a", "#7cc35a", "#fff"]))


def d_milk(cx, cy):
    return cup(cx, cy, "#ffffff")


def d_juice(cx, cy):
    return cup(cx, cy, "#f7a521")


def d_yogurt(cx, cy):
    g = bowl(cx, cy, 40, body="#ffffff", top="#fbfaf4")
    return g + blob(cx - 10, cy - 4, 6, 5, RED, "#a02a1a") + blob(cx + 8, cy - 2, 7, 5, ORA, "#b86020") + blob(cx, cy + 4, 6, 4, "#7a4aa0", "#4a2a6a")


def d_apple(cx, cy):
    g = plate(cx, cy, 50, 28)
    for dx in (-16, 16):
        g += f'<path d="M{cx + dx - 18} {cy} q18 -26 36 0 q-18 14 -36 0 Z" fill="#fffbe8" stroke="{RED}" stroke-width="4"/>'
    return g


def d_pudding(cx, cy):
    return plate(cx, cy, 50, 28) + f'<path d="M{cx - 26} {cy + 4} L{cx - 18} {cy - 30} H{cx + 18} L{cx + 26} {cy + 4} Z" fill="#ffd86a" stroke="#c89a2a" stroke-width="2"/><path d="M{cx - 18} {cy - 30} H{cx + 18} L{cx + 16} {cy - 22} H{cx - 16} Z" fill="#7a3a12"/>'


def d_spaghetti(cx, cy):
    g = plate(cx, cy, 64, 36)
    for i in range(5):
        g += f'<path d="M{cx - 40 + i * 3} {cy + 6 - i * 3} q20 -12 40 0 t36 0" stroke="#f2d27a" stroke-width="4" fill="none"/>'
    return g + blob(cx, cy - 8, 26, 14, "#c0442a", "#8a2a1a") + leaves(cx + 6, cy - 14, 2, "#3f8f3a", 8)


def d_oyakodon(cx, cy):
    g = bowl(cx, cy, 50, body="#2a2a2a", rim="#1a1a1a", top="#ffe37a")
    for dx, dy in [(-20, -2), (4, -6), (20, 2)]:
        g += blob(cx + dx, cy + dy, 9, 6, "#f2e6d0", "#c8a878")
    return g + f'<path d="M{cx - 8} {cy - 8} l10 -2 M{cx + 10} {cy + 4} l10 -4" stroke="#3f8f3a" stroke-width="4"/>'


def d_curry(cx, cy):
    g = plate(cx, cy, 64, 36) + f'<path d="M{cx - 50} {cy} Q{cx - 30} {cy - 30} {cx} {cy - 22} Q{cx - 6} {cy + 20} {cx - 46} {cy + 14} Z" fill="#ffffff" stroke="#e8e0d0" stroke-width="2"/>'
    g += f'<path d="M{cx - 4} {cy - 24} Q{cx + 46} {cy - 30} {cx + 54} {cy} Q{cx + 40} {cy + 28} {cx - 8} {cy + 22} Q{cx + 2} {cy} {cx - 4} {cy - 24} Z" fill="#c4772e"/>'
    return g + f'<rect x="{cx + 14}" y="{cy - 10}" width="12" height="9" rx="2" fill="{ORA}"/><rect x="{cx + 30}" y="{cy + 2}" width="12" height="9" rx="2" fill="#f5e6c4"/>'


DISHES = {"とんかつ": d_tonkatsu, "さけのムニエル": d_salmon, "ハンバーグ": d_hamburg, "からあげ": d_karaage,
          "スクランブルエッグ": d_egg, "麻婆豆腐": d_mabo,
          "米飯": rice, "ロールパン": d_roll, "ラーメン": lambda x, y: d_noodle(x, y), "うどん": lambda x, y: d_noodle(x, y, "#e8c88a", "udon"), "トースト": d_toast,
          "グリーンサラダ": d_salad, "ほうれんそうの\nごまあえ": d_gomaae, "ひじきの煮物": d_hijiki, "ポテトサラダ": d_potato, "かぼちゃの煮物": d_kabocha,
          "みそ汁": miso, "コーンスープ": d_corn, "すまし汁": d_sumashi, "野菜スープ": d_vegsoup, "牛乳": d_milk, "オレンジジュース": d_juice,
          "フルーツヨーグルト": d_yogurt, "りんご": d_apple, "プリン": d_pudding,
          "スパゲッティ\nミートソース": d_spaghetti, "親子丼": d_oyakodon, "カレーライス": d_curry}


def gallery(names, title, color, cols=None, cw=170, ch=170):
    cols = cols or len(names)
    rows = math.ceil(len(names) / cols)
    W, H = cols * cw + 20, rows * ch + 70
    b = f'<rect x="10" y="10" width="{W - 20}" height="44" rx="22" fill="{color}"/>' + t(W / 2, 40, title, 24, "#ffffff")
    for i, n in enumerate(names):
        cx = 10 + (i % cols) * cw + cw / 2
        cy = 70 + (i // cols) * ch + 60
        b += DISHES[n](cx, cy)
        for j, l in enumerate(n.split("\n")):
            b += t(cx, cy + 80 + j * 22 - (11 if "\n" in n else 0), l, 18)
    return svg(W, H, b, CREAM)


def mat(filled=False):
    W, H = 760, 440
    b = f'<rect x="30" y="20" width="700" height="400" rx="26" fill="#f2d7a8" stroke="#d8b47a" stroke-width="3"/>'
    b += ''.join(f'<line x1="{60 + i * 32}" y1="30" x2="{60 + i * 32}" y2="410" stroke="#ebc890" stroke-width="2"/>' for i in range(21))
    slots = {"主菜": (520, 130), "副菜": (230, 130), "副菜②": (380, 200), "主食": (230, 320), "汁物": (520, 320)}
    if filled:
        b += d_salmon(540, 105) + d_gomaae(220, 100) + d_kabocha(380, 215) + rice(220, 305) + miso(540, 305)
        labs = {"主菜": ("主菜 さけのムニエル", 540, 168), "副菜": ("副菜 ごまあえ", 220, 168), "副菜②": ("副菜 かぼちゃの煮物", 380, 278),
                "主食": ("主食 米飯", 220, 372), "汁物": ("汁物 みそ汁", 540, 372)}
        for k, (lab, x, y) in labs.items():
            w = len(lab) * 17 + 24
            b += f'<rect x="{x - w / 2}" y="{y - 22}" width="{w}" height="30" rx="15" fill="#ffffff" opacity=".95"/>' + t(x, y, lab, 17)
    else:
        for k, (x, y) in slots.items():
            if k == "副菜②":
                continue
            b += f'<ellipse cx="{x}" cy="{y}" rx="80" ry="58" fill="#fffaf0" stroke="{RED}" stroke-width="3" stroke-dasharray="10 8"/>' + t(x, y + 9, k, 26, RED)
        b += t(380, 222, "いつ？（朝・昼・夕）", 20, INK)
    return svg(W, H, b, "#ffffff")


def steps():
    items = [("1", "主菜を決める", d_salmon, RED), ("2", "主食を決める", rice, ORA), ("3", "副菜を決める", d_salad, GREEN),
             ("4", "汁物（飲み物）\nを決める", miso, "#c98a4a"), ("5", "バランスを\n確かめる", None, "#6aa3c8")]
    W, H = 1000, 330
    b = ''
    for i, (n, lab, f, c) in enumerate(items):
        x = 20 + i * 196
        b += f'<rect x="{x}" y="20" width="176" height="290" rx="18" fill="#ffffff" stroke="{c}" stroke-width="3"/>'
        b += f'<circle cx="{x + 34}" cy="52" r="22" fill="{c}"/>' + t(x + 34, 61, n, 24, "#ffffff")
        if f:
            b += f(x + 88, 140)
        else:
            for j, gc in enumerate(["#e8545a", "#f08a96", GREEN, "#7cb85a", ORA, "#e0a92e"]):
                b += f'<rect x="{x + 24 + (j % 3) * 44}" y="{100 + (j // 3) * 44}" width="38" height="38" rx="8" fill="{gc}"/>' + t(x + 43 + (j % 3) * 44, 126 + (j // 3) * 44, f"{j + 1}", 18, "#ffffff")
            b += f'<path d="M{x + 60} 214 l14 14 l30 -34" stroke="{GREEN}" stroke-width="8" fill="none" stroke-linecap="round"/>'
        for j, l in enumerate(lab.split("\n")):
            b += t(x + 88, 262 + j * 26 - (13 if "\n" in lab else 0), l, 20)
        if i < 4:
            b += f'<path d="M{x + 180} 165 l12 0 m-7 -7 l7 7 l-7 7" stroke="{INK}" stroke-width="4" fill="none"/>'
    return svg(W, H, b, CREAM)


def day():
    W, H = 960, 360
    b = ''
    meals = [("朝食", [d_toast, d_egg, d_milk], [-60, 40, 0]), ("昼食", [d_spaghetti, d_salad, d_yogurt], [0, 0, 0]), ("夕食", [d_curry, d_gomaae, miso], [0, 0, 0])]
    for i, (name, fs, _) in enumerate(meals):
        x = 20 + i * 314
        b += f'<rect x="{x}" y="20" width="294" height="320" rx="20" fill="#f2d7a8"/>'
        b += f'<circle cx="{x + 46}" cy="62" r="34" fill="#8a6a4a"/>' + t(x + 46, 70, name, 20, "#ffffff")
        b += fs[0](x + 170, 120) + fs[1](x + 90, 250) + fs[2](x + 220, 250)
    return svg(W, H, b, "#ffffff")


def balance_guide():
    """食事バランスガイド（教科書p.51の資料の数値をもとに、こまの形を簡単な図で描き直したもの）"""
    W, H = 960, 520
    rows = [("主食", "ごはん・パン・めん", "5〜7", "#f2a541"),
            ("副菜", "野菜・きのこ・いも・海藻料理", "5〜6", "#6db24e"),
            ("主菜", "肉・魚・卵・大豆料理", "3〜5", "#e2604a")]
    b = ""
    # spinning top: three bands + bottom split into milk / fruit
    top, band = 92, 78
    cx, half = 260, 200
    def xw(y):
        return half * (1 - (y - top) / 380.0)
    y = top
    for i, (name, _, n, col) in enumerate(rows):
        y2 = y + band
        b += f'<path d="M{cx - xw(y)} {y} L{cx + xw(y)} {y} L{cx + xw(y2)} {y2} L{cx - xw(y2)} {y2} Z" fill="{col}" stroke="#ffffff" stroke-width="4"/>'
        b += t(cx, y + band / 2 + 10, name, 28, "#ffffff")
        y = y2
    y2 = y + band
    yb = y2 + 34
    b += f'<path d="M{cx - xw(y)} {y} L{cx} {y} L{cx} {yb} L{cx - xw(y2)} {y2} Z" fill="#8e6bb8" stroke="#ffffff" stroke-width="4"/>'
    b += f'<path d="M{cx} {y} L{cx + xw(y)} {y} L{cx + xw(y2)} {y2} L{cx} {yb} Z" fill="#3aa3a0" stroke="#ffffff" stroke-width="4"/>'
    b += t(cx - xw(y) - 6, y + 52, "牛乳・乳製品", 20, "#6a4a98", "end")
    b += t(cx + xw(y) + 6, y + 52, "果物", 20, "#2a7f7c", "start")
    # axle (water / tea) and rope (exercise)
    b += f'<rect x="{cx - 16}" y="30" width="32" height="62" rx="6" fill="#bfe3f2" stroke="#6aa9c9" stroke-width="3"/>'
    b += t(cx + 30, 56, "水・お茶（こまの軸）", 18, "#3d7fa3", "start")
    b += f'<path d="M{cx - 150} 74 Q{cx - 60} 40 {cx - 22} 66" fill="none" stroke="#8a6a4a" stroke-width="4" stroke-dasharray="8 6"/>'
    b += t(cx - 150, 52, "運動（ひも）", 18, "#8a6a4a", "middle")
    # table on the right
    x0 = 500
    b += t(x0, 60, "1日分のめやす", 22, INK, "start")
    b += t(x0 + 400, 60, "単位：つ（SV）", 16, "#8a6a4a", "end", False)
    items = rows + [("牛乳・乳製品", "", "2", "#8e6bb8"), ("果物", "", "2", "#3aa3a0")]
    for i, (name, ex, n, col) in enumerate(items):
        yy = 82 + i * 80
        b += f'<rect x="{x0}" y="{yy}" width="400" height="68" rx="12" fill="#fffaf0" stroke="{col}" stroke-width="3"/>'
        b += f'<rect x="{x0}" y="{yy}" width="96" height="68" rx="12" fill="{col}"/>'
        b += t(x0 + 48, yy + 46, n, 30 if len(n) < 3 else 26, "#ffffff")
        b += t(x0 + 112, yy + (30 if ex else 44), name, 22, INK, "start")
        if ex:
            b += t(x0 + 112, yy + 56, ex, 16, "#7a5a3a", "start", False)
    return svg(W, H, b, "#ffffff")


if __name__ == "__main__":
    out = {
        "mat.svg": mat(False), "ichiju.svg": mat(True), "steps.svg": steps(), "day.svg": day(), "guide.svg": balance_guide(),
        "shusai.svg": gallery(["とんかつ", "さけのムニエル", "ハンバーグ", "スクランブルエッグ", "からあげ", "麻婆豆腐"], "主菜（1群）", RED, 3),
        "shushoku.svg": gallery(["米飯", "ロールパン", "トースト", "ラーメン", "うどん"], "主食（5群）", ORA, 3),
        "issho.svg": gallery(["スパゲッティ\nミートソース", "親子丼", "カレーライス"], "主菜と主食がいっしょの料理", "#b8462a", 3, 200, 180),
        "fukusai.svg": gallery(["グリーンサラダ", "ほうれんそうの\nごまあえ", "ひじきの煮物", "ポテトサラダ", "かぼちゃの煮物"], "副菜", GREEN, 3),
        "shiru.svg": gallery(["みそ汁", "コーンスープ", "すまし汁", "野菜スープ", "牛乳", "オレンジジュース", "フルーツヨーグルト", "りんご", "プリン"], "汁物・飲み物・デザート", "#c98a4a", 3, 168, 150),
    }
    for k, v in out.items():
        open("src/" + k, "w").write(v)
    print("ok", len(out))
