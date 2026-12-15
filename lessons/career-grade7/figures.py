#!/usr/bin/env python3
"""職業学習（中1）の図（src/*.svg）。pop テーマの色。人物は描かず、仕事は言葉とアイコン風の丸で示す（性別の印象を付けない）。"""
import os

os.makedirs("src", exist_ok=True)
INK, SUB = "#24324a", "#5d6b82"
C = ["#2b7de9", "#20c997", "#ffb000", "#ff5c8a", "#845ef7", "#ff922b"]
SOFT = ["#e7f1ff", "#e3f9f1", "#fff4d6", "#ffe8ef", "#efe9ff", "#fff0e0"]
FONT = "font-family=\"'IPAPGothic','Noto Sans CJK JP',sans-serif\""


def svg(name, w, h, body):
    open(f"src/{name}.svg", "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" {FONT}>'
        f'<rect width="{w}" height="{h}" fill="#ffffff"/>{body}</svg>')


def t(x, y, s, size=20, color=INK, weight="normal", anchor="middle"):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{s}</text>'


# 1. 給食のにんじんが届くまで（6つの仕事の連鎖）
steps = [("畑で|育てる", "農家"), ("集めて|出荷する", "出荷の仕事"), ("市場で|取り引き", "市場で働く人"),
         ("センターへ|運ぶ", "トラックドライバー"), ("洗って切って|調理する", "調理員"), ("教室へ|届ける", "配送の人")]
b = ""
for i, (act, job) in enumerate(steps):
    x = 20 + i * 150
    b += f'<rect x="{x}" y="70" width="130" height="170" rx="18" fill="{SOFT[i]}" stroke="{C[i]}" stroke-width="3"/>'
    b += f'<circle cx="{x + 65}" cy="70" r="24" fill="{C[i]}"/>' + t(x + 65, 79, str(i + 1), 24, "#fff", "bold")
    l1, l2 = act.split("|")
    b += t(x + 65, 138, l1, 19, INK, "bold") + t(x + 65, 164, l2, 19, INK, "bold")
    b += t(x + 65, 215, job, 16 if len(job) > 6 else 18, C[i] if i != 2 else "#b37a00", "bold")
    if i < 5:
        b += f'<path d="M{x + 134},155 l12,0" stroke="{SUB}" stroke-width="4"/><path d="M{x + 144},147 l8,8 l-8,8" fill="none" stroke="{SUB}" stroke-width="4"/>'
b += t(460, 290, "献立を考える：栄養教諭・学校栄養職員　／　安全を守る：保健所などの職員", 19, SUB)
b += t(460, 320, "※流れの例。給食センター・学校の調理室など、地域によってちがう", 15, SUB)
svg("kyushoku", 920, 330, b)

# 2. 1つの学校を支える仕事（中心から放射状）
jobs = ["先生", "栄養教諭・調理員", "学校事務職員", "用務員（校務員）", "スクールカウンセラー", "学校図書館の司書", "学校医・学校歯科医", "教育委員会の職員"]
import math
b = f'<circle cx="460" cy="190" r="78" fill="{C[0]}"/>' + t(460, 182, "わたしたちの", 22, "#fff", "bold") + t(460, 212, "学校", 30, "#fff", "bold")
for i, j in enumerate(jobs):
    a = -math.pi / 2 + i * 2 * math.pi / len(jobs)
    x, y = 460 + 330 * math.cos(a), 190 + 150 * math.sin(a)
    w = 30 + len(j) * 19
    b += f'<line x1="{460 + 80 * math.cos(a):.0f}" y1="{190 + 80 * math.sin(a):.0f}" x2="{x:.0f}" y2="{y:.0f}" stroke="{SOFT[i % 6]}" stroke-width="6"/>'
    b += f'<rect x="{x - w / 2:.0f}" y="{y - 24:.0f}" width="{w}" height="48" rx="24" fill="{SOFT[i % 6]}" stroke="{C[i % 6]}" stroke-width="3"/>'
    b += t(f"{x:.0f}", f"{y + 7:.0f}", j, 19, INK, "bold")
svg("gakko", 920, 380, b)

# 3. 働く目的の3つの観点（重なる円）
b = ""
for (cx, cy, col, soft, l1, l2) in [(330, 150, C[2], SOFT[2], "収入", "生活のため"), (590, 150, C[1], SOFT[1], "社会に役立つ", "人の役に立つ"),
                                     (460, 300, C[3], SOFT[3], "自分らしく生きる", "好き・得意を生かす")]:
    b += f'<circle cx="{cx}" cy="{cy}" r="140" fill="{soft}" fill-opacity="0.85" stroke="{col}" stroke-width="4"/>'
    dy = -30 if cy < 200 else 50
    dx = -55 if cx < 400 else (40 if cx > 500 else 0)
    b += t(cx + dx, cy + dy, l1, 28, INK, "bold") + t(cx + dx, cy + dy + 30, l2, 18, SUB)
b += t(460, 218, "重なって", 17, SUB, "bold") + t(460, 240, "いい", 17, SUB, "bold")
svg("mokuteki", 920, 450, b)
print("ok")
