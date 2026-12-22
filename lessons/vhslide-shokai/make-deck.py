#!/usr/bin/env python3
"""VHSlide 紹介スライド（校内の先生向け）→ VHSlideでできること.vhslide.json

v3: rebuilt around the 7 pillars of the feature map (docs/concept.md).
Rows = pillars (the overview page links to each), right = deeper.
Every feature page quotes a real VHSlide 0.212 capture from assets3/
(made by make-assets3.py). Navy ground for cover and openers, cool paper
for content pages, one colour per pillar.
"""
import base64, json
from pathlib import Path

HERE = Path(__file__).parent
A = HERE / "assets3"
META = json.loads((A / "meta.json").read_text())

NAVY, NAVY2, INK, PAPER, CARD, LINE, MUTED, ONDARK, ONDARK2 = (
    "#101c33", "#1b2a48", "#1c2536", "#f4f5f7", "#ffffff", "#dde2ea", "#6b7689", "#c3cbdb", "#7d8aa5")
PILLARS = {  # n: (name, colour, short features for the overview)
    1: ("つくる", "#0e9f8e", "縦横の配置・シート\n手順マップ・まとめて操作"),
    2: ("書き込む", "#2f6fe4", "回答欄・思考ツール\nアプリ埋め込み"),
    3: ("集める・生かす", "#e8890c", "その場で集計・回答一覧\nCSV・学びの記録"),
    4: ("見せる・見せない", "#7c4dde", "回答の共有\nあえて見せない"),
    5: ("授業を動かす", "#e5533d", "授業コンソール・全員を集合\n担当の割り当て・やさしい表示"),
    6: ("AIでつくる", "#d63f7a", "指導書から入力欄つきの\n授業スライドへ"),
    7: ("はじめよう", "#64748b", "共有・保存・運用の土台\n始め方3ステップ"),
}
ROWS = {0: "はじめに", **{k: v[0] for k, v in PILLARS.items()}}
WHITE = "#ffffff"

_n = 0
def nid(p):
    global _n
    _n += 1
    return f"{p}{_n}"

def rich(t, size, color, font, bold=False, align=None, lh=None):
    attrs = {"font": font, "size": f"{size}px", "color": color, **({"bold": True} if bold else {})}
    ops = []
    for line in t.split("\n"):
        if line:
            ops.append({"insert": line, "attributes": attrs})
        la = {**({"align": align} if align and align != "left" else {}), **({"lineheight": lh} if lh else {})}
        ops.append({"insert": "\n", "attributes": la} if la else {"insert": "\n"})
    return ops

def text(t, x, y, w, h, size=16, color=INK, font="ud", bold=False, align="left", valign="top", lh=None, link=None):
    e = {"id": nid("t"), "type": "text", "x": x, "y": y, "w": w, "h": h, "text": t, "fontSize": size,
         "color": color, "textAlign": align, "verticalAlign": valign,
         "richText": rich(t, size, color, font, bold, align, lh)}
    if bold:
        e["bold"] = True
    if link:
        e["link"] = {"slideId": link}
    return e

def shape(kind, x, y, w, h, fill, stroke=None, sw=0, link=None, dash=None, **tx):
    e = {"id": nid("s"), "type": "shape", "shape": kind, "x": x, "y": y, "w": max(20, w), "h": max(20, h),
         "fill": fill, "stroke": stroke or (fill if fill != "none" else INK), "strokeWidth": sw}
    if dash:
        e["strokeDash"] = dash
    if link:
        e["link"] = {"slideId": link}
    if tx:
        t = tx["t"]; size = tx.get("size", 16); color = tx.get("color", INK); font = tx.get("font", "ud")
        e.update({"text": t, "fontSize": size, "color": color, "textAlign": tx.get("align", "center"),
                  "verticalAlign": tx.get("valign", "middle"),
                  "richText": rich(t, size, color, font, tx.get("bold", False), tx.get("align", "center"))})
        if tx.get("bold"):
            e["bold"] = True
    return e

def tag(x, y, w, h, label, fill, stroke=None, sw=0, size=13, color=WHITE, link=None):
    return [shape("rounded", x, y, w, h, fill, stroke, sw, link=link),
            text(label, x - 6, y + (h - size * 1.4) / 2 - 1, w + 12, size * 1.4 + 4, size, color, bold=True, align="center", valign="middle", link=link)]

def line(x1, y1, x2, y2, color, w=3, head=True):
    x, y = min(x1, x2), min(y1, y2)
    W, H = max(20, abs(x2 - x1)), max(20, abs(y2 - y1))
    px = lambda v, o, s: (v - o) / s * 100
    e = {"id": nid("l"), "type": "line", "x": x, "y": y, "w": W, "h": H, "stroke": color, "strokeWidth": w,
         "lineStart": {"x": px(x1, x, W), "y": px(y1, y, H)}, "lineEnd": {"x": px(x2, x, W), "y": px(y2, y, H)}}
    if head:
        e["endArrow"] = "triangle"
    return e

def hline(x, y, w, color=LINE, sw=1):
    return {"id": nid("l"), "type": "line", "x": x, "y": y - 10, "w": w, "h": 20, "stroke": color, "strokeWidth": sw,
            "lineStart": {"x": 0, "y": 50}, "lineEnd": {"x": 100, "y": 50}}

_cache = {}
class Placed:
    """An asset placed on the slide; maps normalized capture units to slide px."""
    def __init__(self, name, x, y, w):
        m = META[name]
        self.m, self.x, self.y = m, x, y
        self.d = w / m["size"][0]
        self.w, self.h = w, round(m["size"][1] * self.d)
    def pt(self, nx, ny):
        x0, y0 = self.m["crop"][:2]
        return (self.x + (self.m["pad"] + (nx - x0) * self.m["k"]) * self.d,
                self.y + (self.m["pad"] + (ny - y0) * self.m["k"]) * self.d)

def img(name, x, y, w=None, h=None, alt=""):
    m = META[name]
    if w is None:
        w = round(h * m["size"][0] / m["size"][1])
    P = Placed(name, x, y, w)
    if name not in _cache:
        _cache[name] = "data:image/webp;base64," + base64.b64encode((A / f"{name}.webp").read_bytes()).decode()
    return {"id": nid("i"), "type": "image", "x": x, "y": y, "w": P.w, "h": P.h, "src": _cache[name], "altText": alt}, P

def badge(n, x, y, color, r=26):
    return [shape("circle", x - r / 2, y - r / 2, r, r, color, WHITE, 2),
            text(str(n), x - r / 2 - 4, y - r / 2 + 3, r + 8, r - 6, 13, WHITE, bold=True, align="center", valign="middle")]

def mark(P, n, nx, ny, color):
    x, y = P.pt(nx, ny)
    return badge(n, round(x), round(y), color)

def ring(P, box, color, sw=3):
    x0, y0 = P.pt(box[0], box[1]); x1, y1 = P.pt(box[2], box[3])
    return shape("rounded", round(x0), round(y0), round(x1 - x0), round(y1 - y0), "none", color, sw)

def points(items, x, y, w, color, size=16, gap=14):
    """Numbered short phrases: [(n, 'phrase'), ...]."""
    els = []
    for n, t in items:
        lines = t.count("\n") + 1
        h = int(size * 1.5 * lines) + 4
        els += badge(n, x + 13, y + 12, color)
        els.append(text(t, x + 36, y, w - 36, h, size, INK, lh="1.5"))
        y += h + gap
    return els

def pills(words, x, y, w, color, size=14, h=30, gap=8, fill=None, tcolor=None):
    """Wrap a row of rounded tags inside width w. Returns (elements, bottom y)."""
    els, px, py = [], x, y
    for wd in words:
        ww = 26 + len(wd) * (size + 1)
        if px + ww > x + w:
            px, py = x, py + h + gap
        els += tag(px, py, ww, h, wd, fill or CARD, color, 1.5, size, tcolor or color)
        px += ww + gap
    return els, py + h

slides = []
def slide(sid, row, col, title, els, notes, bg=PAPER):
    slides.append({"id": sid, "x": col, "y": row, "title": title, "background": bg,
                   "elements": els, "speakerNotes": notes})

def pillar_nav(p, y=26, dark=False):
    """Seven small squares: where we are among the pillars. Each links to that pillar."""
    els = []
    for k in range(1, 8):
        on = k == p
        c = PILLARS[k][1]
        els.append(shape("rect", 752 + (k - 1) * 24, y, 20, 20, c if on else ("#2a3a5c" if dark else LINE),
                         link=f"o{k}" if k < 7 else "start"))
    return els

def frame(p, col, n_in_row, title, sub=None):
    name, color, _ = PILLARS[p]
    label = f"{p:02d}  {name}"
    els = [*tag(40, 26, 56 + len(name) * 15, 26, label, color),
           *pillar_nav(p),
           text(title, 40, 60, 880, 44, 28, INK, font="sans", bold=True)]
    if sub:
        els.append(text(sub, 40, 104, 880, 26, 15, MUTED))
    els += [hline(40, 510, 880, LINE, 1),
            text("VHSlide でできること", 40, 515, 300, 20, 12, MUTED)]
    hint = []
    if col < n_in_row - 1:
        hint.append("→ くわしく")
    if p < 7:
        hint.append("↓ 次の柱")
    els.append(text("　".join(hint), 620, 515, 300, 20, 12, MUTED, align="right"))
    return els

def opener(p, chips, lead, notes):
    """Navy opener: big number, pillar name, and the pillar's features as linked chips."""
    name, color, _ = PILLARS[p]
    els = [*pillar_nav(p, dark=True),
           text(f"{p:02d}", 36, 96, 300, 130, 110, color, font="sans", bold=True),
           shape("rect", 44, 236, 56, 20, color),
           text(name, 40, 270, 420, 56, 40, WHITE, font="sans", bold=True),
           text(lead, 40, 336, 400, 80, 16, ONDARK, lh="1.5"),
           text("この柱の機能", 500, 92, 420, 22, 13, ONDARK2, bold=True)]
    y = 122
    for k, (label, target) in enumerate(chips):
        els += [shape("rect", 500, y, 420, 50, NAVY2, NAVY2, 0, link=target),
                shape("rect", 500, y, 6, 50, color),
                text(f"{k + 1}", 520, y + 12, 30, 26, 18, color, font="sans", bold=True),
                text(label, 552, y + 13, 330, 26, 17, WHITE, bold=True),
                text("›", 880, y + 9, 30, 30, 22, ONDARK2, align="center")]
        y += 60
    els += [text("VHSlide でできること", 40, 515, 300, 20, 12, ONDARK2),
            text("→ くわしく　↓ 次の柱", 620, 515, 300, 20, 12, ONDARK2, align="right")]
    slides.append({"id": f"o{p}", "x": 0, "y": p, "title": f"{p:02d} {name}", "background": NAVY,
                   "elements": els, "speakerNotes": notes})

# =============================================================== 0 はじめに
e = []
a, _ = img("map-kokugo", 430, 64, 500, alt="1行が1時間の単元マップ")
b, _ = img("stu-q1", 470, 196, 300, alt="生徒が回答を書き込むスライド")
c, _ = img("con-agg", 700, 248, 230, alt="回答の集計")
e += [a, b, c,
      text("VHSlide　校内研修", 40, 70, 360, 22, 14, "#5fd4c4", bold=True),
      text("授業の時間ごとに、\n生徒の考えが\n集まるスライド", 40, 104, 400, 180, 36, WHITE, font="sans", bold=True, lh="1.5"),
      text("見せるスライドから、\n書き込んで集まるスライドへ。", 40, 300, 380, 60, 16, ONDARK, lh="1.5")]
for k in range(1, 8):
    e.append(shape("rect", 40 + (k - 1) * 34, 386, 28, 20, PILLARS[k][1], link=f"o{k}" if k < 7 else "start"))
e += [text("7つの柱で紹介します", 40, 414, 300, 20, 13, ONDARK2),
      text("VHSlide でできること", 40, 515, 300, 20, 12, ONDARK2),
      text("→ くわしく　↓ 次の柱", 620, 515, 300, 20, 12, ONDARK2, align="right")]
slide("cover", 0, 0, "VHSlideでできること", e,
      "（15〜20分）\nVHSlideは、生徒が見るだけのスライドではありません。先生が授業の時間ごとに「書き込めるスライド」を用意し、生徒がそこに考えやデータを入力します。集まった回答は、その場で集計し、共有し、授業に生かせます。\n今日は機能を7つの柱に分けて紹介します。このスライド自体もVHSlideで作っています。右へ進むと「くわしく」、下へ進むと「次の柱」です。", bg=NAVY)

def intro_frame(col, title, sub=None):
    els = [*tag(40, 26, 96, 26, "はじめに", NAVY),
           text(title, 40, 60, 880, 44, 28, INK, font="sans", bold=True)]
    if sub:
        els.append(text(sub, 40, 104, 880, 26, 15, MUTED))
    return els + [hline(40, 510, 880, LINE, 1), text("VHSlide でできること", 40, 515, 300, 20, 12, MUTED),
                  text(("→ くわしく　" if col < 2 else "") + "↓ 次の柱", 620, 515, 300, 20, 12, MUTED, align="right")]

e = intro_frame(1, "配るスライドではなく、集まるスライド", "Googleスライドやキャンバ（Canva）とのちがい")
cards = [(2, "ふつうは「見せる」", "書き込む", "スライドの中に回答欄。\n生徒は自分の端末で入力する。"),
         (1, "ふつうは「1列」", "縦横に並べる", "1行＝1時間。\n単元全体が1枚の地図になる。"),
         (3, "ふつうは「配って終わり」", "集まって生きる", "集計・共有・記録が、\n授業中のその場でできる。")]
for k, (p, a_, b_, c_) in enumerate(cards):
    x0 = 40 + k * 300
    col = PILLARS[p][1]
    e += [shape("rect", x0, 150, 280, 320, CARD, LINE, 1),
          hline(x0, 151, 280, col, 6),
          text(a_, x0 + 24, 178, 240, 22, 14, MUTED),
          text(b_, x0 + 24, 208, 240, 44, 30, col, font="sans", bold=True),
          hline(x0 + 24, 276, 40, col, 3),
          text(c_, x0 + 24, 300, 240, 80, 16, INK, lh="1.5"),
          text(f"→ 柱{p}「{PILLARS[p][0]}」", x0 + 24, 428, 240, 22, 13, col, bold=True, link=f"o{p}")]
slide("vs", 0, 1, "ほかのスライドとのちがい", e,
      "Googleスライドやキャンバ（Canva）は「見せる・作る」ためのスライドです。VHSlideは授業のための道具で、ちがいは3つです。\n1. スライドに回答欄を置ける。生徒は自分の端末から書き込む。\n2. スライドを縦横に並べられる。1行を1時間にすると、単元全体が1枚の地図になる。\n3. 書き込まれた答えが先生の手元に集まり、集計・共有・記録ができる。")

e = intro_frame(2, "7つの柱で見るVHSlide", "押すと、その柱へ飛びます")
for k in range(1, 8):
    name, col, feats = PILLARS[k]
    r, c_ = divmod(k - 1, 4)
    x0, y0 = 40 + c_ * 224, 140 + r * 184
    tgt = f"o{k}" if k < 7 else "start"
    e += [shape("rect", x0, y0, 208, 168, CARD, LINE, 1, link=tgt),
          hline(x0, y0 + 1, 208, col, 6),
          text(f"{k:02d}", x0 + 18, y0 + 20, 80, 40, 30, col, font="sans", bold=True),
          text(name, x0 + 18, y0 + 66, 184, 28, 19, INK, font="sans", bold=True, link=tgt),
          text(feats, x0 + 18, y0 + 102, 184, 50, 13, MUTED, lh="1.5")]
e += [text("右へ進むと\nくわしく", 712, 352, 200, 50, 16, INK, bold=True, lh="1.5"),
      line(670, 376, 704, 376, INK, 3),
      text("下へ進むと\n次の柱", 712, 424, 200, 50, 16, INK, bold=True, lh="1.5"),
      line(686, 410, 686, 462, INK, 3)]
slide("map", 0, 2, "7つの柱", e,
      "VHSlideの機能を、授業の流れに沿って7つの柱に分けました。\n1 つくる（スライドの組み立て）、2 書き込む（生徒の入力）、3 集める・生かす（回答の活用）、4 見せる・見せない（他の人の考えの扱い）、5 授業を動かす（授業中の先生の道具）、6 AIでつくる、7 はじめよう（共有・保存の土台と始め方）。\nカードを押すと、その柱の扉ページへ飛びます。このスライドの行も、この7つの柱で並んでいます。")

# =============================================================== 1 つくる
P1 = PILLARS[1][1]
opener(1, [("1行が、1時間の授業", "p1a"), ("自由進度の実習は、手順マップから", "p1b"),
           ("シートで、教科も単元も1つのファイルに", "p1c"), ("まとめて選んで、まとめて操作", "p1d")],
       "スライドの組み立て方。\n縦横の配置と、シートのタブ。",
       "1つ目の柱は「つくる」、スライドの組み立て方です。ふつうのスライドは1列ですが、VHSlideは縦横に並べられ、さらにシートで分けられます。")

e = frame(1, 1, 5, "1行が、1時間の授業", "単元全体が1枚の地図。全体マップが、そのまま目次になる")
im, P = img("map-kokugo", 40, 136, 880, alt="国語の単元を1行1時間で並べた全体マップ")
e += [im, ring(P, (10, 104, 62, 352), P1), *mark(P, 1, 36, 110, P1),
      ring(P, (64, 104, 1440, 186), P1), *mark(P, 2, 1400, 110, P1)]
e += points([(1, "行の見出しが「第1時」「第2時」…")], 40, 396, 420, P1) + \
     points([(2, "その時間のスライドは、左から右へ")], 480, 396, 440, P1) + \
     [text("国語「今に生きる言葉」（全3時間・39ページ）", 40, 452, 600, 22, 13, MUTED)]
slide("p1a", 1, 1, "1行が1時間", e,
      "国語「今に生きる言葉」（全3時間）の全体マップです。1行が1時間です。\n生徒は今日の行だけを左から右へ進めばよく、前の時間をふり返りたいときは上の行に戻れます。先生は単元全体を1枚で見渡せます。")

e = frame(1, 2, 5, "自由進度の実習は、手順マップから", "技術・家庭科の実習で、マニュアル兼、計画・ふり返りシートとして使う")
a, Pa = img("tejun", 40, 132, 500, alt="手順マップのページ")
b, Pb = img("plan", 560, 132, 360, alt="製作計画表のページ")
e += [a, b, ring(Pa, (1000, 160, 1440, 500), P1), *mark(Pa, 1, 60, 190, P1), *mark(Pa, 2, 1300, 170, P1)]
e += points([(1, "工程のボタンで、そのページへ"), (2, "終わったら「完了」にチェック")], 40, 344, 500, P1, gap=8) + \
     points([(3, "毎時間の目標とふり返り"), (4, "どのページからも手順マップへ戻れる")], 560, 344, 360, P1, gap=8)
slide("p1b", 1, 2, "手順マップ", e,
      "家庭科の製作（クッション作り）の例です。左が「手順マップ」のページで、工程のボタンを押すとそのページへ飛び、終わった工程には「完了」をチェックします。\n右は製作計画表です。毎時間のはじめに目標を書き、終わりにできたことをふり返ります。どのページにも「手順マップへ」のボタンがあり、迷子になりません。")

e = frame(1, 3, 5, "シートで、教科も単元も1つのファイルに", "エクセルのように、下のタブでスライドを分ける")
a, Pa = img("sheet-k", 40, 132, 540, alt="国語のシートを開いた全体マップ。下にシートのタブが並ぶ")
b, Pb = img("sheet-b", 600, 132, 320, alt="家庭科のシートに切り替えた全体マップ")
e += [a, b, ring(Pa, (4, 874, 560, 900), P1), *mark(Pa, 1, 560, 870, P1), *mark(Pb, 2, 200, 868, P1),
      text("タブを押すと、家庭科のシートへ", 600, Pb.y + Pb.h + 4, 320, 20, 13, MUTED)]
e += points([(1, "教科ごと（国語・算数…）に分ける"), (2, "自由進度の単元ごとに分ける"), (3, "生徒が開くのは、1つのファイルだけ")], 600, Pb.y + Pb.h + 38, 320, P1, size=15, gap=6)
slide("p1c", 1, 3, "シート", e,
      "エクセルのように、1つのファイルの中をシートのタブで分けられます。例は、国語・家庭・技術の授業スライドを1つのファイルにまとめたものです。\n小学校なら「国語」「算数」のように教科ごとに、自由進度学習なら単元ごとにシートを分けられます。生徒に渡すのは1つのファイルだけ。1年間の授業をこの1つの画面で完結させる使い方ができます。")

e = frame(1, 4, 5, "まとめて選んで、まとめて操作", "行・列・ページを選んで、比較・絞り込み・削除")
im, P = img("map-select", 40, 132, 600, alt="全体マップで2ページを選んだところ")
e += [im, ring(P, (20, 116, 820, 146), P1), *mark(P, 1, 30, 108, P1),
      ring(P, (180, 250, 470, 350), P1), *mark(P, 2, 470, 250, P1)]
e += points([(1, "比較・絞り込み・削除を、まとめて"), (2, "絞り込むと、格子に並び直す")], 660, 150, 260, P1, size=15, gap=10)
e.append(text("そのほかの「つくる」機能", 40, 390, 400, 20, 13, MUTED, bold=True))
els, _ = pills(["文字（縦書きも）", "図形", "表", "画像の切り抜き", "YouTube動画", "リンク", "PowerPoint読み込み", "印刷・PDF", "JSONで保存", "発表者ノート"], 40, 416, 880, P1, size=13, h=28, gap=8)
e += els
slide("p1d", 1, 4, "まとめて操作", e,
      "全体マップの「選択」で、行・列・ページを選んで、比較・絞り込み・削除をまとめてできます。絞り込んだスライドは、偏りの少ない格子に並び直します。\n下の段は、そのほかの「つくる」機能です。縦書きの文字、図形、表、画像の切り抜き、YouTube動画、スライド同士のリンク、PowerPointの読み込み、印刷・PDF、JSONでの保存、発表者ノートが使えます。")

# =============================================================== 2 書き込む
P2 = PILLARS[2][1]
opener(2, [("スライドが、そのままワークシート", "p2a"), ("答え方を、問いに合わせて選ぶ", "p2b"),
           ("思考ツールも、スライドの中に", "p2c"), ("アプリを埋め込んで、データを入力", "p2d")],
       "生徒の入力。\n回答欄・思考ツール・アプリ。",
       "2つ目の柱は「書き込む」、生徒の側から見たVHSlideです。生徒はスライドを見るだけでなく、スライドの中に書き込みます。")

e = frame(2, 1, 5, "スライドが、そのままワークシート", "生徒は自分の端末で、スライドの回答欄に入力する")
im, P = img("stu-q1", 330, 128, 590, alt="生徒が回答を入力しているスライド")
e += [im, ring(P, (56, 320, 1390, 400), P2), *mark(P, 1, 56, 320, P2),
      ring(P, (56, 486, 700, 580), P2), *mark(P, 2, 56, 490, P2)]
e += points([(1, "あてはまるものを選ぶ\n（複数選択）"), (2, "選んだ理由を書く"), (3, "答えは先生の手元に集まる")], 40, 160, 270, P2, gap=16)
e.append(text("生徒の画面（発表表示）", 330, 486, 400, 20, 13, MUTED))
slide("p2a", 2, 1, "スライドがワークシート", e,
      "生徒の画面です。スライドの中に回答欄があり、生徒は自分の端末で選んだり書いたりします。\n紙のワークシートを配らなくても、答えは先生の手元に集まります。")

e = frame(2, 2, 5, "答え方を、問いに合わせて選ぶ", "回答欄は「フォーム管理」から追加する")
a, Pa = img("stu-order", 40, 132, 440, alt="並べ替えで答える問い（ダイヤモンドランキング）")
b, Pb = img("form", 500, 132, 420, alt="フォーム管理の画面")
e += [a, b, ring(Pa, (1110, 330, 1420, 600), P2), *mark(Pa, 1, 1110, 330, P2), *mark(Pb, 2, 40, 110, P2),
      text("並べ替えで答える（ダイヤモンドランキング）", 40, 418, 440, 20, 13, MUTED)]
e.append(text("回答欄の種類", 500, 292, 300, 20, 13, MUTED, bold=True))
els, yb = pills(["選択", "記述", "数値", "並べ替え", "写真・手描き", "自由入力", "自己評価（ルーブリック）", "感情メーター"], 500, 318, 420, P2, size=14, h=30, gap=8, fill=P2, tcolor=WHITE)
e += els + points([(2, "フォームから欄を追加する")], 500, yb + 18, 420, P2, size=15)
slide("p2b", 2, 2, "答え方を選べる", e,
      "回答欄は「フォーム管理」から追加します。選択、記述、数値、並べ替え、写真・手描き、自由入力、自己評価（ルーブリック）、感情メーターなど、問いに合った答え方を選べます。\n記述ばかりにせず、選ぶ・並べる形を混ぜると、集計もしやすくなります。")

e = frame(2, 3, 5, "思考ツールも、スライドの中に", "生徒がカードを書き込み、先生は区切りごと・生徒ごとに見る")
im, P = img("con-think", 450, 128, 470, alt="思考ツールのカードを区切りごとに見る先生の画面")
e += [im, ring(P, (300, 196, 680, 230), P2), *mark(P, 1, 300, 196, P2)]
e.append(text("使える思考ツール", 40, 142, 300, 20, 13, MUTED, bold=True))
els, yb = pills(["Yチャート", "Xチャート", "ベン図", "クラゲチャート", "フィッシュボーン", "バタフライ", "ピラミッド", "ステップチャート", "心情曲線", "ウェビング（個人・班）", "位置型"], 40, 168, 390, P2, size=14, h=30, gap=8)
e += els + points([(1, "区切りごと・生徒ごとに見る"), (2, "CSVにも保存できる")], 40, yb + 24, 390, P2, size=15, gap=8)
slide("p2c", 2, 3, "思考ツール", e,
      "思考ツールは、生徒が付箋のようなカードを書き込んで使います。Yチャート、Xチャート、ベン図、クラゲチャート、フィッシュボーン、バタフライ、ピラミッド、ステップチャート、心情曲線、ウェビング、位置型が使えます。\n右は先生の画面（授業コンソール）です。区切りごと・生徒ごとに見られ、CSVにも保存できます。")

e = frame(2, 4, 5, "アプリを埋め込んで、データを入力", "1ファイルのHTMLアプリを置き、結果を回答欄に保存する")
im, P = img("app-stu", 40, 128, 560, alt="顔のデザインを試すアプリを生徒が使っている画面")
e += [im, ring(P, (40, 250, 600, 790), P2), *mark(P, 1, 40, 250, P2)]
e += points([(1, "動かして試す"), (2, "結果を回答欄に保存"), (3, "途中の状態も、生徒ごとに残る"), (4, "HTMLファイルを取り込むだけ")], 620, 160, 300, P2, gap=14)
e.append(text("家庭科「顔デザインシミュレーター」（生徒の画面）", 40, 476, 560, 20, 13, MUTED))
slide("p2d", 2, 4, "アプリ埋め込み", e,
      "スライドに、1ファイルのHTMLアプリを埋め込めます。例は家庭科の「顔デザインシミュレーター」で、生徒は目や口を動かして表情を試し、決めた結果を回答欄に保存します。\n途中の状態も生徒ごとに残り、授業コンソールで全員分を見られます。アプリはHTMLファイルを取り込むだけで使えます。")

# =============================================================== 3 集める・生かす
P3 = PILLARS[3][1]
opener(3, [("答えは、その場で集計", "p3a"), ("回答一覧とCSV", "p3b"), ("学びの記録を、帳票で残す", "p3c")],
       "回答の活用。\n集計・一覧・記録。",
       "3つ目の柱は「集める・生かす」です。生徒が書き込んだ答えは、先生の手元に集まります。集まった答えをどう授業に生かせるかを見ていきます。")

e = frame(3, 1, 4, "答えは、その場で集計", "設問ごとのグラフが、回答に合わせて自動で更新される")
im, P = img("con-agg", 470, 124, 450, alt="設問ごとの集計グラフ")
e += [im, ring(P, (140, 66, 1080, 360), P3), *mark(P, 1, 140, 66, P3),
      text("12", 34, 150, 160, 120, 100, P3, font="sans", bold=True),
      text("/12", 178, 186, 120, 70, 52, MUTED, font="sans", bold=True),
      text("人が回答", 300, 222, 140, 30, 18, INK, bold=True),
      text("挙手を数える時間が、\n話し合う時間に変わります。", 40, 290, 410, 60, 17, INK, lh="1.5")]
e += points([(1, "選んだ人数が、すぐにグラフに"), (2, "「一人ずつ」と「集計」を切り替え")], 40, 380, 410, P3, size=15, gap=8)
slide("p3a", 3, 1, "その場で集計", e,
      "授業コンソールの「設問ごとの集計」です。12人全員が回答し、選んだ人数がすぐにグラフになります。回答に合わせて自動で更新されます。\n「一人ずつ」と「集計」を切り替えて見られます。挙手を数える時間が、話し合う時間に変わります。")

e = frame(3, 2, 4, "回答一覧とCSV", "全員の回答を1つの表で。ルーブリックの評価も含めて書き出せる")
im, P = img("con-list", 340, 124, 580, alt="回答一覧の表")
e += [im, ring(P, (980, 98, 1300, 130), P3), *mark(P, 2, 980, 98, P3)]
e += points([(1, "全員の回答を、1つの表に"), (2, "CSVで保存\n（ルーブリック付きも）"), (3, "記述は「言葉の分析」で\nワードクラウドに")], 40, 160, 290, P3, gap=16)
slide("p3b", 3, 2, "回答一覧・CSV", e,
      "「回答一覧」では、全員の回答を1つの表で見られます。CSVで保存でき、ルーブリックの評価も含めて1つのファイルにできます。\n記述の回答は「言葉の分析」で、よく出る言葉をワードクラウドで表示できます（外部の分析サービスを使うため、学校のネットワーク設定によっては使えません）。")

e = frame(3, 3, 4, "学びの記録を、帳票で残す", "1人ずつの記録と、生徒×時間の回答状況")
a, Pa = img("con-record", 40, 128, 430, alt="学びの記録（タイムライン）")
b, Pb = img("con-status", 490, 128, 430, alt="学びの記録（回答状況の表）")
e += [a, b, ring(Pa, (150, 120, 1060, 145), P3), *mark(Pa, 1, 150, 120, P3), ring(Pb, (150, 170, 920, 520), P3), *mark(Pb, 2, 150, 170, P3)]
e += points([(1, "1人ずつ、単元を通した記録")], 40, 420, 430, P3, size=15) + \
     points([(2, "生徒×時間の回答状況が一目で")], 490, 420, 430, P3, size=15) + \
     [text("全員分の印刷・PDF、一括CSV出力もできる", 40, 466, 600, 20, 13, MUTED)]
slide("p3c", 3, 3, "学びの記録", e,
      "「学びの記録」では、生徒一人一人の回答を、単元を通して読みやすい帳票で残せます。右の「回答状況」は、生徒×時間の表で、誰がどこまで答えたかが一目で分かります。\n全員分をまとめて印刷・PDFにしたり、一括でCSVに出力したりもできます。")

# =============================================================== 4 見せる・見せない
P4 = PILLARS[4][1]
opener(4, [("他の人の考えを、全員で読む", "p4a"), ("あえて見せない、も選べる", "p4b")],
       "他の人の考えの扱い。\n見せる・見せないを先生が決める。",
       "4つ目の柱は「見せる・見せない」です。友だちの考えを読ませたいときも、あえて読ませたくないときも、先生が決められます。")

e = frame(4, 1, 3, "他の人の考えを、全員で読む", "スライドの回答を全員に共有する")
im, P = img("share", 330, 124, 590, alt="生徒の回答を全員に共有する画面")
e += [im, ring(P, (146, 186, 318, 214), P4), *mark(P, 1, 146, 186, P4),
      ring(P, (146, 166, 290, 180), P4), *mark(P, 2, 300, 160, P4)]
e += points([(1, "「このスライドの回答を\n全員に共有」を押す"), (2, "名前を出す・出さないを選ぶ"), (3, "並べ方を選び、\n画面いっぱいに表示")], 40, 160, 280, P4, gap=16)
e.append(text("よい例は、選んで全員の画面に大きく見せられる", 40, 440, 280, 40, 13, MUTED, lh="1.5"))
slide("p4a", 4, 1, "回答の共有", e,
      "授業コンソールの「生徒のスライド」で、スライドの回答を全員に共有できます。名前を出すか出さないかを選べます。\n共有された回答は、並べ方を選べ、画面いっぱいにも表示できます。よいチャートや生徒のスライドを選んで、全員の画面に大きく見せることもできます。")

e = frame(4, 2, 3, "あえて見せない、も選べる", "他者参照をさせない設定")
a, Pa = img("as-console", 40, 128, 470, alt="ゲストの表示を「自分の担当のみ」にする設定")
b, Pb = img("as-smap", 530, 128, 390, alt="自分の担当ページだけが表示された生徒の画面")
e += [a, b, ring(Pa, (1150, 84, 1350, 104), P4), *mark(Pa, 1, 1150, 84, P4), ring(Pb, (0, 70, 420, 96), P4), *mark(Pb, 2, 10, 70, P4),
      text("先生：ゲストの表示「自分の担当のみ」", 40, 352, 470, 20, 13, MUTED),
      text("生徒：自分のページだけが見える", 530, 400, 390, 20, 13, MUTED)]
e += points([(1, "表示範囲は先生が切り替える"), (2, "自分の担当だけを表示"), (3, "スライドや行を隠す・名前を出さない")], 40, 386, 470, P4, size=15, gap=4)
slide("p4b", 4, 2, "あえて見せない", e,
      "反対に、あえて他の人の考えを見せない設定もできます。授業コンソールの「ゲストの表示」を「自分の担当のみ」にすると、生徒の画面には自分のページだけが表示されます。\nほかに、スライドや行を生徒から隠す、思考ツールで名前を出さずに見せる、といったこともできます。")

# =============================================================== 5 授業を動かす
P5 = PILLARS[5][1]
opener(5, [("授業コンソールで、全員の今が見える", "p5a"), ("「全員を集合」で、説明に集中", "p5b"),
           ("1人1行を、割り当てる", "p5c"), ("やさしい表示で、言葉をやさしく", "p5d")],
       "授業中の先生の道具。\n見る・集める・任せる。",
       "5つ目の柱は「授業を動かす」、授業中に先生が使う機能です。")

e = frame(5, 1, 5, "授業コンソールで、全員の今が見える", "受付・回答・集計・思考ツール・記録を1画面で")
im, P = img("con-slides", 300, 124, 620, alt="授業コンソールの画面")
e += [im, ring(P, (140, 80, 625, 108), P5), *mark(P, 1, 140, 80, P5),
      ring(P, (0, 100, 130, 900), P5), *mark(P, 2, 20, 120, P5), ring(P, (140, 228, 950, 600), P5), *mark(P, 3, 950, 240, P5)]
e += points([(1, "5つのタブを切り替える"), (2, "スライドを選ぶ"), (3, "生徒一人一人の回答が並ぶ")], 40, 160, 250, P5, gap=16)
slide("p5a", 5, 1, "授業コンソール", e,
      "授業コンソールです。左でスライドを選ぶと、生徒一人一人の回答が並びます。上のタブで「回答一覧」「設問ごとの集計」「思考ツール」「学びの記録」に切り替えられます。\nワークシートの受付の開始・終了や、ゲストの表示範囲もここで決めます。この画面の操作は、生徒の画面には影響しません。")

e = frame(5, 2, 5, "「全員を集合」で、説明に集中", "生徒の画面を、先生が発表しているページにそろえる")
a, Pa = img("follow-t", 40, 140, 410, alt="先生の発表画面")
b, Pb = img("follow-s", 510, 140, 410, alt="先生と同じページになった生徒の画面")
e += [a, b, line(456, 262, 504, 262, P5, 4),
      text("先生の画面", 40, 392, 300, 20, 14, MUTED, bold=True), text("生徒の画面", 510, 392, 300, 20, 14, MUTED, bold=True)]
e += points([(1, "押すと、全員が先生と同じページに。ページを進めると、ついてくる")], 40, 428, 880, P5, size=15) + \
     [text("集合中に、生徒が自分の端末から発表することもできる（ノートを見ながら）", 40, 470, 880, 20, 13, MUTED)]
slide("p5b", 5, 2, "全員を集合", e,
      "発表中に「全員を集合」を押すと、生徒の画面が先生と同じページになります。先生がページを進めると、生徒もついてきます。説明を聞かせたいときに、生徒が先のページに進んでしまうのを防げます。\n集合中に、生徒が自分の端末から発表することもできます。先生の画面は発表表示になり、生徒はノートを見ながら話せます。")

e = frame(5, 3, 5, "1人1行を、割り当てる", "共有した生徒一人一人に、担当する行・列・ページを")
a, Pa = img("as-tmap", 40, 124, 430, alt="行ごとに生徒の名前が入った先生の画面")
e += [a, ring(Pa, (70, 120, 640, 210), P5), *mark(Pa, 1, 70, 120, P5)]
e += points([(1, "行ごとに担当を決める"), (2, "生徒は自分の行だけ編集できる"), (3, "班での共同編集、\nフィードバック・差し戻しも")], 500, 160, 420, P5, gap=16)
e.append(text("例：「わたしたちの地域の防災」1人1行のまとめ", 500, 330, 420, 20, 13, MUTED))
slide("p5c", 5, 3, "担当の割り当て", e,
      "共有した生徒一人一人に、担当する行・列・ページを割り当てられます。例は1人1行で地域の防災を調べてまとめる課題で、生徒は自分の行だけを編集できます。\n班での共同編集や、先生からのフィードバック・差し戻しもできます。")

e = frame(5, 4, 5, "やさしい表示で、言葉をやさしく", "生徒の画面の言葉を、やさしい表現に切り替える")
a, Pa = img("stu-q1", 40, 136, 430, alt="ふつうの表示")
b, Pb = img("stu-easy", 490, 136, 430, alt="やさしい表示")
e += [a, b, ring(Pa, (60, 482, 240, 526), P5), ring(Pb, (60, 482, 280, 526), P5),
      text("ふつう：「理由・考え」", 40, 410, 430, 22, 15, INK, bold=True),
      text("やさしい：「わけ・かんがえ」", 490, 410, 430, 22, 15, P5, bold=True)]
e += points([(1, "授業コンソールの「表示モード」で切り替え。先生の画面も合わせられる")], 40, 448, 880, P5, size=15)
slide("p5d", 5, 4, "やさしい表示", e,
      "授業コンソールの「表示モード」を「やさしい」にすると、生徒の画面の言葉がやさしい表現になります。例では「理由・考え」が「わけ・かんがえ」に変わっています。\n先生の画面も同じ表示に合わせられます。低学年や、日本語の支援が必要な児童・生徒に使えます。")

# =============================================================== 6 AIでつくる
P6 = PILLARS[6][1]
opener(6, [("指導書から、入力欄つきの授業スライドへ", "p6a"), ("実際に作った授業スライド", "p6b")],
       "授業スライドの作り方。\n専用スキルをAIに渡す。",
       "6つ目の柱は「AIでつくる」です。ここまで見てきた入力欄つきのスライドは、AIで作れます。")

e = frame(6, 1, 3, "指導書から、入力欄つきの授業スライドへ", "AIに専用スキルを渡すと、VHSlideの作り方が分かる")
steps = [("指導書・教科書", "写真やPDFを\nAIに渡す"), ("専用スキル", "VHSlideの作り方を\nAIに教える"), ("授業スライド", "回答欄・図・ノートつき。\nそのまま開ける")]
for k, (h_, s_) in enumerate(steps):
    x0 = 40 + k * 300
    last = k == 2
    e += [shape("rect", x0, 150, 264, 230, NAVY if last else CARD, NAVY if last else LINE, 1),
          hline(x0, 151, 264, P6, 6),
          text(f"{k + 1}", x0 + 24, 176, 60, 50, 38, P6, font="sans", bold=True),
          text(h_, x0 + 24, 236, 230, 34, 22, WHITE if last else INK, font="sans", bold=True),
          text(s_, x0 + 24, 286, 230, 60, 15, ONDARK if last else MUTED, lh="1.5")]
    if k < 2:
        e.append(line(x0 + 268, 265, x0 + 296, 265, P6, 4))
e += points([(1, "Claude と Gemini（Muse）に対応"), (2, "AIが作った教材スペック（LessonSpec）を、そのまま読み込める")], 40, 404, 880, P6, size=15, gap=6)
slide("p6a", 6, 1, "AIで授業スライドを作る", e,
      "指導書や教科書の写真・PDFをAIに渡し、VHSlide専用のスキル（作り方の手順書）も一緒に渡すと、回答欄・図・発表者ノートつきの授業スライドができます。できたファイルは、そのままVHSlideで開けます。\nClaudeとGemini（Muse）に対応しています。AIが作った教材スペック（LessonSpec）を読み込むこともできます。")

e = frame(6, 2, 3, "実際に作った授業スライド", "国語・家庭・技術。指導書の写真から作成")
caps = ["国語　今に生きる言葉", "家庭　ほっこりTheぶ〜トン", "家庭　バランスの良い献立作り", "技術　椅子の製作", "家庭　6つの食品群", "家庭　衣服の手入れ"]
for k in range(6):
    im, Pk = img(f"deck-k{k + 1}", 40 + (k % 3) * 296, 124 + (k // 3) * 190, 250, alt=caps[k] + "の表紙")
    im["x"] += 20
    e += [im, text(caps[k], 60 + (k % 3) * 296, Pk.y + Pk.h - 4, 260, 20, 13, INK, bold=True)]
slide("p6b", 6, 2, "作った授業スライドの例", e,
      "これまでに作った例です。国語「今に生きる言葉」、家庭科「ほっこりTheぶ〜トン」「バランスの良い献立作り」「6つの食品群」「衣服の手入れ」、技術「椅子の製作」。どれも回答欄・図・発表者ノートが入っています。")

# =============================================================== 7 はじめよう
P7 = PILLARS[7][1]
e = [*pillar_nav(7, dark=True),
     *tag(40, 26, 56 + 5 * 15, 26, "07  はじめよう", P7),
     text("まずは、1時間分から", 40, 62, 700, 56, 40, WHITE, font="sans", bold=True)]
steps = [("開く", "スライドのファイルを「ファイル → 開く」"), ("クラウドに保存", "回答欄が使えるようになる"), ("生徒に共有", "招待リンクを渡し、授業コンソールで見守る")]
for k, (h_, s_) in enumerate(steps):
    y0 = 146 + k * 70
    e += [hline(40, y0, 880, "#2a3a5c", 2),
          text(f"{k + 1}", 40, y0 + 12, 50, 50, 34, "#5fd4c4", font="sans", bold=True),
          text(h_, 100, y0 + 18, 260, 36, 24, WHITE, font="sans", bold=True),
          text(s_, 380, y0 + 22, 540, 30, 17, ONDARK)]
e += [hline(40, 146 + 3 * 70, 880, "#2a3a5c", 2),
      text("土台になる機能", 40, 384, 300, 20, 13, ONDARK2, bold=True)]
els, _ = pills(["クラウド保存", "招待リンクと参加の承認", "編集権限", "端末への自動保存", "バックアップと復旧", "保存容量の見える化", "学校の運用ページ"], 40, 410, 880, "#3a4a6c", size=14, h=32, gap=10, fill=NAVY2, tcolor=WHITE)
e += els + [text("VHSlide でできること", 40, 515, 300, 20, 12, ONDARK2)]
slide("start", 7, 0, "はじめよう", e,
      "始め方は3ステップです。スライドのファイルを「ファイル → 開く」で開き、クラウドに保存すると回答欄が使えるようになります。招待リンクを生徒に渡せば、授業コンソールで全員の様子を見守れます。\n下は、それを支える土台の機能です。参加の承認と編集権限、端末への自動保存、バックアップと復旧、保存容量の見える化、学校での運用の手引きがあります。\nまずは1時間分から試してみてください。", bg=NAVY)

deck = {"version": 1, "title": "VHSlideでできること",
        "sheets": [{"id": "main", "name": "VHSlideでできること", "rowLabels": {str(k): v for k, v in ROWS.items()}}],
        "slides": slides}
out = HERE / "VHSlideでできること.vhslide.json"
out.write_text(json.dumps(deck, ensure_ascii=False), encoding="utf-8")
print(out.name, len(slides), "slides", out.stat().st_size // 1024, "KB")
