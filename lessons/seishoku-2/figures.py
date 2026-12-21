#!/usr/bin/env python3
"""図（SVG）を作る → src/*.svg

- shun.svg   旬の例（教科書の図1は複製せず、notes.md の旬の例から作り直したもの）
- trend.svg  ほうれんそうの入荷量と価格の「傾向」（月ごとの数値は使わない。形は notes.md の読み取り傾向だけに合わせたイメージ）
- label-fish.svg      パック詰めの魚の表示ラベル（自作の模式図。○○は実際の値の代わり）
- label-veg-beef.svg  野菜の表示・牛肉の個体識別番号の表示（自作の模式図）
"""
import os

os.makedirs("src", exist_ok=True)
F = 'font-family="IPAPGothic, sans-serif"'
INK, SUB, RED, GREEN, ORANGE, YEL, BROWN, BLUE = "#3b2a20", "#7a6555", "#d94a32", "#3f8f3a", "#f28c28", "#f2c14e", "#8b5a3c", "#4a7fb0"


def svg(name, w, h, body):
    open(f"src/{name}", "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
        f'<rect width="{w}" height="{h}" fill="#ffffff"/>{body}</svg>')


def t(x, y, s, size=20, fill=INK, anchor="middle", weight="normal"):
    return f'<text x="{x}" y="{y}" {F} font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


# ---------- 旬の例 ----------
SEASONS = [("春", "#e98aa5", "#fdeef2", [], ["たけのこ", "アスパラガス"]),
           ("夏", "#e0a030", "#fff6df", [], ["トマト", "なす", "きゅうり"]),
           ("秋", ORANGE, "#fff0e2", ["さんま", "さば", "さけ"], ["さといも", "さつまいも", "生しいたけ"]),
           ("冬", BLUE, "#e8f1fa", ["たら", "ぶり"], ["はくさい", "ほうれんそう", "ねぎ"])]
b = []
W, H = 900, 440
cw = 214
for i, (name, col, soft, fish, veg) in enumerate(SEASONS):
    x = 12 + i * (cw + 8)
    b.append(f'<rect x="{x}" y="10" width="{cw}" height="392" rx="18" fill="{soft}" stroke="{col}" stroke-width="3"/>')
    b.append(f'<circle cx="{x + cw / 2}" cy="54" r="34" fill="{col}"/>' + t(x + cw / 2, 66, name, 34, "#ffffff", weight="bold"))
    y = 118
    for label, items, c in (("魚介類", fish, BLUE), ("野菜など", veg, GREEN)):
        if not items:
            continue
        b.append(t(x + 16, y, label, 17, SUB, "start"))
        y += 10
        for it in items:
            b.append(f'<rect x="{x + 14}" y="{y}" width="{cw - 28}" height="32" rx="16" fill="#ffffff" stroke="{c}" stroke-width="2"/>')
            b.append(t(x + cw / 2, y + 24, it, 21, INK, weight="bold"))
            y += 38
        y += 22
b.append(t(450, 430, "旬の例（地域や品種によって、時期はちがう）", 18, SUB))
svg("shun.svg", W, H, "".join(b))

# ---------- ほうれんそうの入荷量と価格の傾向（イメージ） ----------
# 値は数値データではなく、notes.md の傾向（入荷量：11〜3月に多く7〜9月に少ない／価格：9月ごろ最も高く3〜4月ごろ最も安い）を形にしただけの相対値
VOL = [0.9, 0.85, 0.8, 0.6, 0.5, 0.4, 0.25, 0.2, 0.25, 0.45, 0.8, 0.95]
PRICE = [0.45, 0.4, 0.3, 0.3, 0.4, 0.5, 0.7, 0.85, 0.95, 0.8, 0.55, 0.5]
W, H = 900, 440
x0, y0, pw, ph = 90, 50, 720, 300   # plot area
step = pw / 12
b = []
# 入荷量が多い時期（11〜3月）の帯
for m0, m1 in ((0, 3), (10, 12)):
    b.append(f'<rect x="{x0 + m0 * step}" y="{y0}" width="{(m1 - m0) * step}" height="{ph}" fill="#e9f5e1"/>')
b.append(t(x0 + 1.5 * step, y0 + 22, "入荷量が多い", 17, GREEN, weight="bold"))
b.append(t(x0 + 11 * step, y0 + 22, "多い", 17, GREEN, weight="bold"))
b.append(f'<line x1="{x0}" y1="{y0 + ph}" x2="{x0 + pw}" y2="{y0 + ph}" stroke="{SUB}" stroke-width="2"/>')
for i, v in enumerate(VOL):
    bh = v * (ph - 40)
    b.append(f'<rect x="{x0 + i * step + 12}" y="{y0 + ph - bh}" width="{step - 24}" height="{bh}" rx="4" fill="{GREEN}" opacity="0.55"/>')
    b.append(t(x0 + i * step + step / 2, y0 + ph + 26, f"{i + 1}月", 17, INK))
pts = " ".join(f"{x0 + i * step + step / 2:.1f},{y0 + ph - p * (ph - 40):.1f}" for i, p in enumerate(PRICE))
b.append(f'<polyline points="{pts}" fill="none" stroke="{RED}" stroke-width="5" stroke-linejoin="round"/>')
for i, p in enumerate(PRICE):
    b.append(f'<circle cx="{x0 + i * step + step / 2:.1f}" cy="{y0 + ph - p * (ph - 40):.1f}" r="6" fill="{RED}"/>')
# 縦軸は数値なし（高い・安い／多い・少ない）
b.append(t(x0 - 12, y0 + 30, "高い", 16, RED, "end") + t(x0 - 12, y0 + ph - 6, "安い", 16, RED, "end"))
b.append(t(x0 - 46, y0 + ph / 2 + 6, "価格", 18, RED, weight="bold"))
b.append(t(x0 + pw + 12, y0 + 30, "多い", 16, GREEN, "start") + t(x0 + pw + 12, y0 + ph - 6, "少ない", 16, GREEN, "start"))
b.append(t(x0 + pw + 44, y0 + ph / 2 + 6, "入荷量", 18, GREEN, weight="bold"))
# 凡例
b.append(f'<rect x="200" y="12" width="26" height="18" fill="{GREEN}" opacity="0.55"/>' + t(232, 28, "入荷量（棒）", 18, INK, "start"))
b.append(f'<line x1="420" y1="21" x2="460" y2="21" stroke="{RED}" stroke-width="5"/>' + t(468, 28, "価格（折れ線）", 18, INK, "start"))
b.append(t(450, 412, "※傾向を表したイメージ図（月ごとの数値ではない）", 18, SUB))
b.append(t(450, 434, "東京都中央卸売市場Webページ（2022年）のデータの傾向をもとに作成", 16, SUB))
svg("trend.svg", W, H, "".join(b))


# ---------- 表示ラベル（模式図） ----------
def callout(x1, y1, x2, y2, text, col, anchor="start"):
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="2.5"/>'
            f'<circle cx="{x1}" cy="{y1}" r="5" fill="{col}"/>' + t(x2 + (8 if anchor == "start" else -8), y2 + 7, text, 20, col, anchor, "bold"))


W, H = 900, 420
b = []
# パック（上から見た図）
b.append(f'<rect x="250" y="30" width="400" height="360" rx="26" fill="#f3f6f8" stroke="#b9c4cc" stroke-width="3"/>')
b.append(f'<ellipse cx="450" cy="130" rx="150" ry="62" fill="#f6b99a" stroke="#d98a66" stroke-width="3"/>')
b.append(f'<path d="M330 128 Q450 98 570 128" stroke="#ffffff" stroke-width="5" fill="none" opacity="0.8"/>')
# ラベル
lx, ly, lw, lh = 290, 210, 320, 160
b.append(f'<rect x="{lx}" y="{ly}" width="{lw}" height="{lh}" rx="6" fill="#ffffff" stroke="{INK}" stroke-width="2"/>')
rows = [("名称", "さけ（切り身）"), ("原産地", "○○県"), ("", "養殖　解凍"), ("消費期限", "○○.○○.○○"), ("保存方法", "○℃以下で保存")]
for i, (k, v) in enumerate(rows):
    yy = ly + 28 + i * 27
    if k:
        b.append(t(lx + 12, yy, k, 16, SUB, "start"))
    b.append(t(lx + 100, yy, v, 18, INK, "start", "bold"))
b.append(f'<rect x="{lx + lw - 96}" y="{ly + 8}" width="86" height="36" rx="4" fill="{RED}"/>' + t(lx + lw - 53, ly + 33, "○○○円", 18, "#ffffff", weight="bold"))
b.append(callout(lx + 8, ly + 22, 230, 70, "名称", RED, "end"))
b.append(callout(lx + 8, ly + 49, 230, 130, "原産地", RED, "end"))
b.append(callout(lx + 8, ly + 76, 230, 190, "養殖・解凍", RED, "end"))
b.append(callout(lx + 8, ly + 103, 230, 250, "消費期限", RED, "end"))
b.append(callout(lx + 8, ly + 130, 230, 310, "保存方法", RED, "end"))
b.append(callout(lx + lw - 10, ly + 26, 680, 236, "価格", RED))
b.append(t(760, 120, "○○は、実際の", 17, SUB) + t(760, 144, "表示では数字や", 17, SUB) + t(760, 168, "地名が入る", 17, SUB))
b.append(t(450, 412, "パック詰めされた魚の表示の例（模式図）", 18, SUB))
svg("label-fish.svg", W, H, "".join(b))

W, H = 900, 420
b = []
# 野菜：袋＋ラベル
b.append(f'<rect x="40" y="40" width="360" height="320" rx="20" fill="#f4faf0" stroke="{GREEN}" stroke-width="3"/>')
b.append(t(220, 80, "野菜", 26, GREEN, weight="bold"))
b.append(f'<path d="M150 330 C120 230 150 150 200 110 C230 150 250 230 230 330 Z" fill="#7cc06a" stroke="#3f8f3a" stroke-width="3"/>')
b.append(f'<path d="M190 330 C200 240 230 170 280 140 C300 200 290 260 260 330 Z" fill="#9fd48d" stroke="#3f8f3a" stroke-width="3"/>')
b.append(f'<rect x="230" y="230" width="150" height="96" rx="6" fill="#ffffff" stroke="{INK}" stroke-width="2"/>')
b.append(t(305, 266, "チンゲン菜", 20, INK, weight="bold") + t(305, 304, "○○県産", 20, INK, weight="bold"))
b.append(t(305, 350, "名称・原産地", 18, RED, weight="bold"))
# 牛肉：パック＋ラベル
b.append(f'<rect x="460" y="40" width="400" height="320" rx="20" fill="#fdf0ec" stroke="{RED}" stroke-width="3"/>')
b.append(t(660, 80, "牛肉", 26, RED, weight="bold"))
b.append(f'<path d="M520 130 Q600 100 700 125 Q800 150 790 205 Q700 240 600 225 Q510 205 520 130 Z" fill="#e57c78" stroke="#b94f4b" stroke-width="3"/>')
b.append(f'<path d="M560 160 Q640 150 740 180" stroke="#ffffff" stroke-width="5" fill="none" opacity="0.8"/>')
b.append(f'<rect x="500" y="248" width="320" height="96" rx="6" fill="#ffffff" stroke="{INK}" stroke-width="2"/>')
b.append(t(516, 278, "名称　牛肉（国産）", 18, INK, "start", "bold"))
b.append(t(516, 304, "個体識別番号", 16, SUB, "start"))
b.append(f'<rect x="516" y="312" width="288" height="24" fill="#fff4d6" stroke="{ORANGE}" stroke-width="2"/>' + t(660, 330, "□□□□□□□□□□", 18, INK))
b.append(t(660, 392, "個体識別番号 → 生産履歴（トレーサビリティ）を確認できる", 18, RED, weight="bold"))
b.append(t(450, 416, "野菜・牛肉の表示の例（模式図。番号は実際の表示では数字が入る）", 16, SUB))
svg("label-veg-beef.svg", W, H, "".join(b))
print("ok")
