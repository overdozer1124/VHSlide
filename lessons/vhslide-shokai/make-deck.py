#!/usr/bin/env python3
"""VHSlide 紹介スライド（校内の先生向け）→ VHSlideでできること.vhslide.json

Hand-designed deck (not the lesson template). Every feature page quotes a real
VHSlide 0.205 screen capture from assets/ (made by make-assets.py).
Rows = topics (the map itself is the table of contents), right = deeper.
"""
import base64, json
from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
A = HERE / "assets"

# Palette and type follow the Claude Design version of this deck:
# paper ground, mincho (shippori) headings, UD body, deep-green openers, orange only for numbers/marks.
BG, INK, GREEN, ORANGE, MINT, MUTED, LINE, PAPER = (
    "#f7f6f1", "#1d2b26", "#1f4d3f", "#e0712c", "#dcebe2", "#7a867f", "#d9d6cc", "#ffffff")
DARK, OTEXT, SOFT = "#17362c", "#b0501a", "#4b5a53"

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

def text(t, x, y, w, h, size=20, color=INK, font="ud", bold=False, align="left", valign="top", lh=None, link=None):
    e = {"id": nid("t"), "type": "text", "x": x, "y": y, "w": w, "h": h, "text": t, "fontSize": size,
         "color": color, "textAlign": align, "verticalAlign": valign,
         "richText": rich(t, size, color, font, bold, align, lh)}
    if bold:
        e["bold"] = True
    if link:
        e["link"] = {"slideId": link}
    return e

def shape(kind, x, y, w, h, fill, stroke=None, sw=0, opacity=None, link=None, **tx):
    e = {"id": nid("s"), "type": "shape", "shape": kind, "x": x, "y": y, "w": max(20, w), "h": max(20, h),
         "fill": fill, "stroke": stroke or fill, "strokeWidth": sw}
    if opacity is not None:
        e["opacity"] = opacity
    if link:
        e["link"] = {"slideId": link}
    if tx:
        t = tx["t"]; size = tx.get("size", 18); color = tx.get("color", INK); font = tx.get("font", "ud")
        e.update({"text": t, "fontSize": size, "color": color, "textAlign": tx.get("align", "center"),
                  "verticalAlign": tx.get("valign", "middle"),
                  "richText": rich(t, size, color, font, tx.get("bold", False), tx.get("align", "center"))})
        if tx.get("bold"):
            e["bold"] = True
    return e

def arrow(x1, y1, x2, y2, color=ORANGE, w=3):
    x, y = min(x1, x2), min(y1, y2)
    W, H = max(20, abs(x2 - x1)), max(20, abs(y2 - y1))
    px = lambda v, o, s: (v - o) / s * 100
    return {"id": nid("l"), "type": "line", "x": x, "y": y, "w": W, "h": H, "stroke": color, "strokeWidth": w,
            "lineStart": {"x": px(x1, x, W), "y": px(y1, y, H)}, "lineEnd": {"x": px(x2, x, W), "y": px(y2, y, H)},
            "endArrow": "triangle"}

def hline(x, y, w, color=LINE, sw=2):
    return {"id": nid("l"), "type": "line", "x": x, "y": y - 10, "w": w, "h": 20, "stroke": color, "strokeWidth": sw,
            "lineStart": {"x": 0, "y": 50}, "lineEnd": {"x": 100, "y": 50}}

_img_cache = {}
def img(name, x, y, w=None, h=None, alt=""):
    """Place an asset inside the box (keeps aspect). Returns element and actual rect."""
    p = A / f"{name}.webp"
    iw, ih = Image.open(p).size
    if w and h:
        s = min(w / iw, h / ih)
    elif w:
        s = w / iw
    else:
        s = h / ih
    W, H = round(iw * s), round(ih * s)
    if w and h:  # centre inside box
        x, y = x + (w - W) // 2, y + (h - H) // 2
    if name not in _img_cache:
        _img_cache[name] = "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode()
    return {"id": nid("i"), "type": "image", "x": x, "y": y, "w": W, "h": H, "src": _img_cache[name], "altText": alt}, (x, y, W, H)

def badge(n, x, y, r=30):
    return [shape("circle", x, y, r, r, ORANGE),
            text(str(n), x - 5, y + 2, r + 10, r - 4, 17, "#ffffff", bold=True, align="center", valign="middle")]

def legend(items, x, y, w, gap=18, size=19):
    """Numbered notes: [(n, 'phrase'), ...] — short phrases, not bullet text."""
    els = []
    for n, t in items:
        lines = t.count("\n") + 1
        h = int(size * 1.5 * lines) + 6
        els += badge(n, x, y + 1)
        els.append(text(t, x + 42, y, w - 42, h, size, INK, lh="1.5"))
        y += h + gap
    return els

def frame(row, col, n_in_row, kicker, title, sub=None):
    """Common chrome: eyebrow, mincho heading, footer with page position and nav hint."""
    els = [text(kicker, 48, 40, 700, 24, 14, OTEXT, bold=True),
           text(title, 48, 64, 864, 56, 32, INK, font="shippori", bold=True)]
    if sub:
        els.append(text(sub, 48, 118, 860, 32, 18, MUTED))
    els += [hline(48, 498, 864, LINE, 1),
            text("VHSlide でできること", 48, 506, 300, 24, 13, MUTED)]
    hint = []
    if col < n_in_row - 1:
        hint.append("→ くわしく")
    if row < 6:
        hint.append("↓ 次の話題")
    els.append(text("　".join(hint), 600, 506, 312, 24, 13, MUTED, align="right"))
    return els

def opener(row, n_in_row, title, lead, notes):
    """Deep-green section opener with a huge orange number (first slide of each row)."""
    els = [text(f"{row:02d}", 44, 96, 400, 150, 120, ORANGE, font="shippori", bold=True),
           shape("rect", 52, 262, 64, 20, ORANGE),
           text(title, 48, 300, 864, 70, 48, "#ffffff", font="shippori", bold=True),
           text(lead, 48, 380, 864, 40, 20, MINT),
           text("VHSlide でできること", 48, 506, 300, 24, 13, "#9fb8ad"),
           text("→ くわしく　↓ 次の話題" if row < 6 else "", 600, 506, 312, 24, 13, "#9fb8ad", align="right")]
    slides.append({"id": f"o{row}", "x": 0, "y": row, "title": title, "background": DARK,
                   "elements": els, "speakerNotes": notes})

slides = []
def slide(sid, row, col, title, els, notes):
    slides.append({"id": sid, "x": col, "y": row, "title": title, "background": DARK if sid == "r6a" else BG,
                   "elements": els, "speakerNotes": notes})

ROWS = {0: "はじめに", 1: "縦横で単元をつくる", 2: "生徒が書き込む", 3: "集めて生かす",
        4: "授業を動かす", 5: "AIでつくる", 6: "はじめよう"}
FIRST = {1: "o1", 2: "o2", 3: "o3", 4: "o4", 5: "o5", 6: "r6a"}

# ---------------------------------------------------------------- 0 はじめに
e = []
i1, _ = img("map-kokugo", 430, 75, 500, None, "1行が1時間の単元マップ")
i2, _ = img("stu-q1", 490, 260, 310, None, "生徒が回答を書き込むスライド")
i3, _ = img("agg", 760, 215, 165, None, "回答の集計")
e += [i1, i2, i3,
      text("VHSlide　校内研修", 48, 64, 400, 26, 15, OTEXT, bold=True),
      text("授業の時間ごとに、\n生徒の考えが\n集まるスライド", 48, 104, 380, 190, 36, INK, font="shippori", bold=True, lh="1.5"),
      shape("rect", 48, 310, 48, 20, ORANGE),
      text("見せるスライドから、\n書き込んで集まるスライドへ。", 48, 350, 380, 70, 18, SOFT, lh="1.5"),
      hline(48, 498, 864, LINE, 1),
      text("VHSlide でできること", 48, 506, 300, 24, 13, MUTED),
      text("→ くわしく　↓ 次の話題", 600, 506, 312, 24, 13, MUTED, align="right")]
slide("cover", 0, 0, "VHSlideでできること", e,
      "（15〜20分）\nVHSlideは、生徒が見るだけのスライドではありません。先生が授業の時間ごとに「書き込めるスライド」を用意し、生徒がそこに考えやデータを入力します。集まった回答は、その場で集計し、共有し、授業に生かせます。\nこのスライド自体もVHSlideで作っています。右へ進むと「くわしく」、下へ進むと「次の話題」です。")

e = frame(0, 1, 3, "ふつうのスライドとのちがい", "配るスライドではなく、集まるスライド")
cols = [("見せる", "書き込む", "スライドの中に回答欄。\n生徒は自分の端末で入力する。", GREEN),
        ("1列に並べる", "縦横に並べる", "1行＝1時間。\n単元全体が1枚の地図になる。", GREEN),
        ("配って終わり", "集まって生きる", "集計・共有・記録が、\n授業中のその場でできる。", OTEXT)]
for k, (a, b, c, col) in enumerate(cols):
    x0 = 48 + k * 296
    e += [shape("rect", x0, 160, 276, 300, PAPER, PAPER, 0),
          hline(x0, 162, 276, GREEN if k < 2 else ORANGE, 6),
          text(a, x0 + 24, 192, 228, 28, 15, MUTED),
          text(b, x0 + 24, 222, 236, 50, 30, col, font="shippori", bold=True),
          text(c, x0 + 24, 300, 228, 120, 16, SOFT, lh="1.5")]
slide("vs", 0, 1, "ふつうのスライドとのちがい", e,
      "Googleスライドやキャンバ（Canva）は「見せる・作る」ためのスライドです。VHSlideは授業のための道具で、ちがいは3つです。\n1. スライドに回答欄を置ける。生徒は自分の端末から書き込む。\n2. スライドを縦横に並べられる。1行を1時間にすると、単元全体が1枚の地図になる。\n3. 書き込まれた答えが先生の手元に集まり、集計・共有・記録ができる。")

e = frame(0, 2, 3, "このスライドの見方", "地図が、そのまま目次です")
for k in range(1, 7):
    y0 = 158 + (k - 1) * 54
    e += [shape("rect", 48, y0, 330, 44, PAPER, PAPER, 0, link=FIRST[k],
                t=f"{k:02d}　{ROWS[k]}", size=19, color=INK, align="left", bold=True)]
    for c in range({1: 5, 2: 5, 3: 5, 4: 4, 5: 3, 6: 1}[k]):
        e.append(shape("rect", 398 + c * 34, y0 + 8, 26, 28, MINT if c else DARK))
e += [text("押すと、その話題へ飛びます", 48, 480, 330, 24, 14, MUTED),
      text("右へ進むと\nくわしく", 640, 210, 280, 80, 26, INK, font="shippori", bold=True, lh="1.25"),
      arrow(560, 248, 630, 248),
      text("下へ進むと\n次の話題", 640, 340, 280, 80, 26, INK, font="shippori", bold=True, lh="1.25"),
      arrow(596, 330, 596, 400)]
slide("toc", 0, 2, "このスライドの見方", e,
      "行ごとに話題が分かれています。左の見出しを押すと、その話題の1枚目へ飛びます（スライドどうしをつなぐリンク機能）。\n授業でも同じ作りが使えます。1行を1時間にすると、生徒は今日の行を左から右へ進めばよく、先生は単元全体を1枚の地図で見渡せます。")

# ---------------------------------------------------------------- 1 縦横で単元をつくる
opener(1, 5, '縦横で単元をつくる', '1行が1時間。自由進度の実習も、教科ごとのシートも。', 'ここからは、スライドの並べ方の話です。ふつうのスライドは1列ですが、VHSlideは縦横に並べられます。これが授業づくりでどう生きるかを見ていきます。')
e = frame(1, 1, 5, "01 縦横で単元をつくる", "1行が、1時間の授業")
im, _ = img("map-kokugo", 330, 150, 610, 340, "国語の単元を1行1時間で並べた全体マップ")
e += [im] + legend([(1, "行の見出しが\n「第1時」「第2時」…"), (2, "その時間のスライドは\n左から右へ")], 48, 180, 270)
slide("r1a", 1, 1, "1行が1時間", e,
      "国語「今に生きる言葉」（全3時間）の全体マップです。1行が1時間です。\n生徒は今日の行だけを左から右へ進めばよく、前の時間をふり返りたいときは上の行に戻れます。先生は単元全体を1枚で見渡せます。")

e = frame(1, 2, 5, "01 縦横で単元をつくる", "単元内自由進度学習にも")
im, _ = img("map-buton", 360, 140, 570, 350, "製作の工程ごとに行を分けた全体マップ")
e += [im] + legend([(1, "「手順マップ」から\n自分の工程へ"), (2, "工程ごとに1行。\n進み方は生徒が決める")], 48, 180, 300)
slide("r1b", 1, 2, "単元内自由進度学習", e,
      "家庭科の製作（クッション作り）の例です。工程ごとに1行にしてあり、生徒は自分の進み具合に合わせて工程を選びます。\n教室で一斉に説明しなくても、各自がスライドを見ながら進められます。実習のマニュアルとして使えます。")

e = frame(1, 3, 5, "01 縦横で単元をつくる", "マニュアル兼、計画・ふり返りシート")
a, _ = img("tejun", 48, 150, 430, None, "手順マップのページ")
b, _ = img("plan", 494, 150, 430, None, "製作計画表のページ")
e += [a, b] + legend([(1, "工程へ飛ぶボタン"), (2, "終わったらチェック")], 48, 420, 420, gap=6, size=17) \
    + legend([(3, "どこからでも手順マップへ"), (4, "毎時間の目標とふり返り")], 494, 420, 420, gap=6, size=17)
slide("r1c", 1, 3, "マニュアル兼計画・ふり返りシート", e,
      "左は「手順マップ」のページです。工程のボタンを押すとそのページへ飛び、終わった工程にはチェックを入れます。どのページにも「手順マップへ」のボタンがあり、迷子になりません。\n右は製作計画表です。毎時間のはじめに目標を書き、終わりにできたことをふり返ります。技術・家庭科の実習を自由進度で進めるときに便利です。")

e = frame(1, 4, 5, "01 縦横で単元をつくる", "シートで、教科も単元も1つのファイルに")
a, _ = img("sheet-k", 48, 140, 530, None, "国語のシートを開いた全体マップ。下にシートのタブが並ぶ")
b, _ = img("sheet-b", 626, 140, 300, None, "家庭科のシートに切り替えた全体マップ")
e += [a, b, text("国語のシート", 48, 118, 200, 22, 14, MUTED), text("タブを押すと家庭科のシート", 626, 118, 300, 22, 14, MUTED)] \
    + legend([(1, "エクセルのように\nシートのタブで分ける"), (2, "ファイルは1つだけ"), (3, "教科ごと・単元ごとに\n切り替える")], 626, 346, 300, gap=8, size=17)
slide("r1d", 1, 4, "シート機能", e,
      "エクセルのように、1つのファイルの中をシートのタブで分けられます。例は、国語・家庭・技術の授業スライドを1つのファイルにまとめたものです。\n小学校なら「国語」「算数」のように教科ごとに、自由進度学習なら単元ごとにシートを分けられます。\n生徒に渡すのは1つのファイルだけ。1年間の授業をこの1つの画面で完結させる使い方ができます。")

# ---------------------------------------------------------------- 2 生徒が書き込む
opener(2, 5, '生徒が書き込む', 'スライドがワークシートになる。答え方も、思考ツールも、アプリも。', '次は、生徒の側から見たVHSlideです。生徒はスライドを見るだけでなく、スライドの中に書き込みます。')
e = frame(2, 1, 5, "02 生徒が書き込む", "スライドが、そのままワークシート")
im, _ = img("stu-q1", 360, 140, 570, 350, "生徒が回答を入力しているスライド")
e += [im] + legend([(1, "選ぶ問い\n（複数選択）"), (2, "選んだ理由を\n書く欄")], 48, 180, 300)
slide("r2a", 2, 1, "スライドがワークシート", e,
      "生徒の画面です。スライドの中に回答欄があり、生徒は自分の端末で選んだり書いたりします。\n紙のワークシートを配らなくても、答えは先生の手元に集まります。")

e = frame(2, 2, 5, "02 生徒が書き込む", "答え方を、問いに合わせて選べる")
a, _ = img("stu-order", 48, 150, 470, None, "並べ替えで答える問い")
b, _ = img("form-panel", 548, 150, 364, None, "回答欄を作るフォームの画面")
e += [a, b]
px, yy = 548, 312
for w in ["選択", "記述", "数値", "並べ替え", "写真", "自己評価"]:
    ww = 44 + len(w) * 17
    if px + ww > 912:
        px, yy = 548, yy + 42
    e.append(shape("rounded", px, yy, ww, 34, ORANGE if w == "並べ替え" else MINT,
                   t=w, size=15, color="#ffffff" if w == "並べ替え" else GREEN, bold=True))
    px += ww + 10
e += legend([(1, "フォームから欄を追加"), (3, "並べ替えで大事な順に")], 548, 408, 364, gap=6, size=16)
slide("r2b", 2, 2, "答え方を選べる", e,
      "回答欄は「フォーム」から追加します。選択、記述、数値、並べ替え、写真、自己評価（ルーブリック）など、問いに合った答え方を選べます。\n記述ばかりにせず、選ぶ・並べる形を混ぜると、集計もしやすくなります。")

e = frame(2, 3, 5, "02 生徒が書き込む", "思考ツールも、スライドの中に")
a, _ = img("ychart", 48, 150, 440, None, "生徒がYチャートにカードを書き込む画面")
b, _ = img("think-zone", 504, 150, 420, None, "先生側で区切りごとにカードを見る画面")
e += [a, b, text("Yチャート・Xチャート・ベン図・クラゲチャートなど", 48, 440, 440, 30, 17, INK)] \
    + legend([(1, "区切りごと・生徒ごとに"), (2, "誰が書いたかも見える")], 504, 424, 420, gap=4, size=16)
slide("r2c", 2, 3, "思考ツール", e,
      "思考ツールは、生徒が付箋のようなカードを書き込んで使います。左が生徒の画面（Yチャート）、右が先生の画面です。\n先生は区切りごと・生徒ごとに見られます。CSVにも保存できます。")

e = frame(2, 4, 5, "02 生徒が書き込む", "アプリを埋め込んで、データを入力")
a, _ = img("app-stu", 48, 140, 520, None, "顔のデザインを試すアプリを生徒が使っている画面")
b, _ = img("app-list", 584, 150, 340, None, "アプリの一覧")
e += [a, b] + legend([(1, "動かして試す"), (2, "結果を回答欄に保存"), (3, "HTMLファイルを\n取り込むだけ")], 584, 300, 340, gap=6, size=17)
slide("r2d", 2, 4, "アプリ埋め込み", e,
      "計算やシミュレーションのアプリ（1ファイルのHTML）をスライドに埋め込めます。例は、クッションの顔のデザインを試すアプリです。\nアプリで試した結果は、そのまま回答欄に保存できます。アプリはAIに作ってもらうこともできます。")

# ---------------------------------------------------------------- 3 集めて生かす
opener(3, 5, '集めて生かす', 'その場で集計し、記録に残し、共有する。あえて見せないことも。', '生徒が書き込んだ答えは、先生の手元に集まります。集まった答えをどう授業に生かせるかを見ていきます。')
e = frame(3, 1, 5, "03 集めて生かす", "答えは、その場で集計")
im, _ = img("agg", 520, 64, 392, 420, "設問ごとの集計グラフ")
e += [im, text("12", 44, 140, 150, 120, 100, OTEXT, font="shippori", bold=True),
      text("/12", 172, 168, 140, 90, 64, MUTED, font="shippori", bold=True),
      text("人が回答", 312, 214, 160, 34, 18, INK, bold=True),
      text("挙手を数える時間が、\n話し合う時間に変わります。", 48, 290, 440, 70, 18, SOFT, lh="1.5")] \
    + legend([(1, "選んだ人数が、すぐにグラフに")], 48, 390, 440, size=17)
slide("r3a", 3, 1, "その場で集計", e,
      "授業コンソールの「設問ごとの集計」です。生徒が答えると、選んだ人数がすぐにグラフになります。\n挙手で数える代わりに、全体の傾向を見せてから話し合いに入れます。")

e = frame(3, 2, 5, "03 集めて生かす", "一覧で見る。記録に残す")
a, _ = img("list", 48, 140, 440, None, "回答一覧の表")
b, _ = img("record", 504, 140, 420, None, "学びの記録の画面")
e += [a, b] + legend([(2, "一覧はCSVで保存")], 48, 440, 440, size=17) + legend([(3, "1人ずつ、単元の記録")], 504, 440, 420, size=17)
slide("r3b", 3, 2, "一覧・CSV・学びの記録", e,
      "「回答一覧」では全員の答えを表で見られ、CSVで保存できます。\n「学びの記録」では、生徒1人ずつの答えを単元を通して見られます。印刷やPDFにもでき、評価の資料になります。")

e = frame(3, 3, 5, "03 集めて生かす", "他の人の考えを、全員で見る")
im, _ = img("shared", 360, 140, 570, 350, "生徒の回答を全員に共有する画面")
e += [im] + legend([(1, "このスライドの回答を\n全員に共有"), (2, "友だちの考えが\n並んで見える")], 48, 180, 300)
slide("r3c", 3, 3, "他者参照の共有", e,
      "先生が「このスライドの回答を全員に共有」を押すと、生徒の画面にもクラス全員の答えが並びます。\n友だちの考えを読んで、自分の考えを見直すきっかけにできます。共有するかどうか、いつ共有するかは先生が決めます。")

e = frame(3, 4, 5, "03 集めて生かす", "あえて見せない、もできる")
a, _ = img("hide-stu", 48, 140, None, 350, "自分の担当ページだけが表示された生徒の画面")
b, _ = img("hide-con", 392, 150, 300, None, "ゲストの表示範囲の設定")
c, _ = img("think-anon", 708, 140, 220, None, "名前を出さない思考ツールの一覧")
e += [a, b, c] + legend([(1, "自分のページだけ表示"), (2, "表示範囲は先生が切り替え"), (3, "名前を出さずに見せる")], 392, 330, 520, gap=10, size=18)
slide("r3d", 3, 4, "他者参照をさせない", e,
      "見せることと同じくらい、「見せない」ことも大切です。\n1. 生徒には自分の担当ページだけを表示できます。\n2. 表示の範囲は、授業コンソールで先生が切り替えます。\n3. 思考ツールは、名前を出さずに「生徒1」「生徒2」として見せられます。\n自分の考えを先に持たせたいとき、評価に使うときに使います。")

# ---------------------------------------------------------------- 4 授業を動かす
opener(4, 4, '授業を動かす', '全員の今を見て、説明のときは集め、一人一人に役割を渡す。', 'ここからは、授業中に先生が使う機能です。')
e = frame(4, 1, 4, "04 授業を動かす", "授業コンソールで、全員の今が見える")
im, _ = img("console", 320, 132, 620, 360, "授業コンソールの画面")
e += [im] + legend([(1, "ワークシートの\n受付を開く・閉じる"), (2, "スライドを選ぶ"), (3, "生徒一人一人の\n回答が並ぶ")], 48, 170, 260)
slide("r4a", 4, 1, "授業コンソール", e,
      "授業コンソールは、授業中の先生の操作盤です。ワークシートの受付の開始・終了、スライドごとの生徒の回答、集計、思考ツール、学びの記録が1つの画面にまとまっています。\n机間指導をしなくても、誰が書けていて、誰が止まっているかが分かります。")

e = frame(4, 2, 4, "04 授業を動かす", "「全員を集合」で、先生の説明に集中")
a, _ = img("follow-t", 48, 140, 410, None, "先生の発表画面")
b, _ = img("follow-s", 508, 140, 410, None, "先生と同じページになった生徒の画面")
e += [a, b, arrow(464, 276, 502, 276, ORANGE, 4)] + legend([(1, "押すと、生徒の画面が先生と同じページに")], 48, 462, 700, size=18) \
    + [text("先生の画面", 48, 422, 200, 24, 15, MUTED), text("生徒の画面", 508, 422, 200, 24, 15, MUTED)]
slide("r4b", 4, 2, "全員を集合", e,
      "説明したいときは「全員を集合」を押します。生徒の画面が先生の発表しているページに切り替わり、先生がページを進めると生徒の画面もついてきます。\n自由に進めていた生徒を、いったん先生の説明に集中させたいときに使います。終わったら「集合を終了」で、生徒はまた自分のページに戻ります。")

e = frame(4, 3, 4, "04 授業を動かす", "1人1行を割り当てる")
a, _ = img("assign-t", 120, 160, 300, 290, "行ごとに生徒の名前が入った先生の画面")
b, _ = img("assign-s", 540, 160, 300, 290, "自分の行だけが見える生徒の画面")
e += [a, b, arrow(432, 320, 528, 320, ORANGE, 4),
      text("先生の画面", 150, 132, 200, 24, 15, MUTED), text("生徒（上田さん）の画面", 570, 132, 260, 24, 15, MUTED)] \
    + legend([(1, "行ごとに担当を決める")], 120, 462, 400, size=17) + legend([(2, "生徒は自分の行だけ編集")], 540, 462, 400, size=17)
slide("r4c", 4, 3, "担当スライドの割り当て", e,
      "共有した生徒一人一人に、担当するスライド（行・列・ページ）を割り当てられます。例は「1人1行」で、地域の防災についてまとめる場面です。\n生徒は自分の担当だけを編集でき、他の人のページは壊せません。表示も自分の担当だけにできます。")

# ---------------------------------------------------------------- 5 AIでつくる
opener(5, 3, 'AIでつくる', '指導書の写真から、入力欄つきの授業スライドへ。', '最後に、授業スライドの作り方です。ここまで見てきた入力欄つきのスライドは、AIで作れます。')
e = frame(5, 1, 3, "05 AIでつくる", "指導書から、入力欄つきの授業スライドへ")
steps = [("指導書・教科書", "写真やPDFを\nAIに渡す"), ("専用スキル", "VHSlideの作り方を\nAIに教える"), ("授業スライド", "回答欄・図・ノートつき。\nそのまま開ける")]
for k, (h_, s_) in enumerate(steps):
    x0 = 48 + k * 300
    last = k == 2
    e += [shape("rect", x0, 170, 264, 230, DARK if last else PAPER, DARK if last else PAPER, 0),
          hline(x0, 172, 264, ORANGE if last else GREEN, 6),
          text(f"{k + 1}", x0 + 24, 192, 60, 50, 36, "#f0a26e" if last else OTEXT, font="shippori", bold=True),
          text(h_, x0 + 24, 250, 230, 40, 24, "#ffffff" if last else GREEN, font="shippori", bold=True),
          text(s_, x0 + 24, 304, 230, 80, 16, "#bfd3c9" if last else SOFT, lh="1.5")]
    if k < 2:
        e.append(arrow(x0 + 268, 285, x0 + 296, 285, ORANGE, 4))
e.append(text("Claude・Gemini（Muse）に対応。評価規準や留意点は発表者ノートへ。", 48, 440, 860, 30, 17, MUTED))
slide("r5a", 5, 1, "AIで授業スライドを作る", e,
      "VHSlide専用の「スキル」をAIに渡すと、指導書や教科書の写真から、回答欄つきの授業スライドを作れます。\n1. 指導書・教科書のページを写真やPDFで渡す。\n2. AIはスキルに書かれた作り方（入力欄の置き方、図の描き方、評価の入れ方）に従う。\n3. できたファイルをVHSlideで開けば、そのまま授業で使える。\n先生は、内容が正しいかを確かめて直すことに時間を使えます。")

e = frame(5, 2, 3, "05 AIでつくる", "実際に作った授業スライド")
for k in range(6):
    im, _ = img(f"deck-k{k + 1}", 70 + (k % 3) * 284, 140 + (k // 3) * 162, 260, None, "AIで作った授業スライドの表紙")
    e.append(im)
e.append(text("国語・家庭・技術。指導書の写真から作成", 70, 466, 600, 26, 16, MUTED))
slide("r5b", 5, 2, "作った授業スライドの例", e,
      "これまでに作った例です。国語「今に生きる言葉」、家庭科「ほっこりTheぶ〜トン」「バランスの良い献立作り」「6つの食品群」「衣服の手入れ」、技術「椅子の製作」。\nどれも回答欄・図・発表者ノートが入っています。")

# ---------------------------------------------------------------- 6 はじめよう
e = [text("はじめよう", 48, 40, 400, 24, 14, "#f0a26e", bold=True),
     text("まずは、1時間分から", 48, 66, 864, 70, 44, "#ffffff", font="shippori", bold=True)]
steps = [("開く", "スライドのファイルを「ファイル → 開く」"), ("クラウドに保存", "回答欄が使えるようになる"), ("生徒に共有", "招待リンクを渡し、授業コンソールで見守る")]
for k, (h_, s_) in enumerate(steps):
    y0 = 186 + k * 92
    e += [hline(48, y0, 864, "#3a5f52", 2),
          text(f"{k + 1}", 48, y0 + 14, 60, 60, 44, "#f0a26e", font="shippori", bold=True),
          text(h_, 120, y0 + 22, 280, 44, 28, "#ffffff", font="shippori", bold=True),
          text(s_, 420, y0 + 28, 492, 40, 18, "#bfd3c9")]
e += [hline(48, 186 + 3 * 92, 864, "#3a5f52", 2),
      text("VHSlide でできること", 48, 506, 300, 24, 13, "#9fb8ad")]
slide("r6a", 6, 0, "はじめよう", e,
      "はじめ方は3つです。\n1. スライドのファイルを「ファイル → 開く」で開く。\n2. 「クラウドに保存」すると回答欄が使えるようになる。\n3. 生徒に共有（招待リンク）し、授業コンソールで見守る。\nまずは1時間分、ふだんのワークシートを置き換えるところから試してみてください。")

deck = {"version": 1, "title": "VHSlideでできること",
        "sheets": [{"id": "main", "name": "VHSlideでできること", "rowLabels": {str(k): v for k, v in ROWS.items()}}],
        "slides": slides}
out = HERE / "VHSlideでできること.vhslide.json"
out.write_text(json.dumps(deck, ensure_ascii=False), encoding="utf-8")
print(out.name, len(slides), "slides", out.stat().st_size // 1024, "KB")
