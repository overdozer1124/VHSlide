#!/usr/bin/env python3
"""教科書p.56〜57の図1・図2と、食品表示の例を描き直す → src/*.svg"""
from art import g
F = 'font-family="Noto Sans CJK JP, IPAPGothic, sans-serif"'
def svg(n, w, h, b):
    open(f'src/{n}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" {F}><rect width="{w}" height="{h}" fill="#ffffff"/>{b}</svg>')
def T(x, y, t, s=16, c='#3b2f25', b=0, a='middle'): return f'<text x="{x}" y="{y}" font-size="{s}" fill="{c}" text-anchor="{a}"{" font-weight=\"bold\"" if b else ""}>{t}</text>'
def pill(x, y, t, c, w=None, s=17):
    w = w or len(t) * s + 26
    return f'<rect x="{x-w/2}" y="{y-16}" width="{w}" height="32" rx="16" fill="#fff" stroke="{c}" stroke-width="3"/>' + T(x, y + 6, t, s, b=1)
def L(d, c): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="3" stroke-linejoin="round"/>'
def food(n, x, y, c, r=33): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="{c}" stroke-width="2.5"/>' + g(n, x - r * .74, y - r * .74, r * 1.48) + T(x, y + r + 19, n, 16)

# 図1 だいずの加工の例（教科書と同じつながり。横長の画面に合わせて並べ直した）
O_, V, G = '#e98a5a', '#8d7cc4', '#58b295'
b = ''
R1, Y0, P1, Y1, P2, Y2, P3, Y3 = 30, 36, 88, 154, 232, 298, 376, 442
def food2(n, x, y, c): return f'<rect x="{x-36}" y="{y+R1}" width="72" height="24" fill="#fff"/><circle cx="{x}" cy="{y}" r="{R1}" fill="#fff" stroke="{c}" stroke-width="2.5"/>' + g(n, x - 23, y - 23, 46) + T(x, y + R1 + 19, n, 17)
b += L(f'M460 {Y0} H170 V{Y1} M395 {Y0} V{P1} M460 {Y0} H660 V{Y1} M460 {Y0} H840 V{Y1}', O_)
b += L(f'M395 {P1} V{P1+24} H340 V{Y1} M395 {P1+24} H450 V{Y1}', O_)
b += L(f'M170 {Y1} V{Y2} M170 {P2+24} H70 V{Y2} M170 {P2+24} H270 V{Y2}', V)
b += L(f'M450 {Y1} V{P2+24} H400 V{Y2} M450 {P2+24} H500 V{Y2} M660 {Y1} V{Y2}', V)
b += L(f'M500 {Y2} V{P3} H820 V{Y3} M610 {P3} V{Y3} M610 {P3+24} H530 V{Y3} M610 {P3+24} H690 V{Y3}', G)
b += f'<circle cx="460" cy="{Y0}" r="33" fill="#fff" stroke="{O_}" stroke-width="3"/>' + g('だいず', 434, Y0 - 26, 52) + T(418, 26, 'だいず', 21, b=1, a='end')
for x, t in ((170, '蒸す・煮る'), (395, '絞る'), (660, '煎る'), (840, '油を抽出')): b += pill(x, P1, t, O_, s=18)
for x, n in ((170, '水煮'), (340, 'おから'), (450, '豆乳'), (660, '煎り豆'), (840, '大豆油')): b += food2(n, x, Y1, O_)
for x, t in ((170, '発酵させる'), (450, '熱す・固める'), (660, 'ひく')): b += pill(x, P2, t, V, s=18)
for x, n in ((70, 'みそ'), (170, 'しょうゆ'), (270, '納豆'), (400, '湯葉'), (500, '豆腐'), (660, 'きな粉')): b += food2(n, x, Y2, V)
b += pill(610, P3, '揚げる', G, s=18) + pill(820, P3, '凍結・乾燥', G, s=18)
for x, n in ((530, 'がんもどき'), (610, '生揚げ'), (690, '油揚げ'), (820, '凍り豆腐')): b += food2(n, x, Y3, G)
svg('daizu', 920, 500, b)

# 図2 さまざまな加工食品の例（目的ごとに1枚。1枚に2段まで）
def groups(col, bg, gs, y0, H, size=118):
    W = 920; gap = 14; b = ''; x = 0
    unit = (W - gap * (len(gs) - 1)) / sum(m for _, a, m in gs)
    for t, a, m in gs:
        w = unit * m; pw = len(t) * 20 + 28; mid = y0 + 38 + (H - 38 - 40) / 2
        b += f'<rect x="{x+1.5}" y="{y0+18}" width="{w-3}" height="{H-20}" rx="16" fill="{bg}" stroke="{col}" stroke-width="2.5"/>'
        b += f'<rect x="{x+w/2-pw/2}" y="{y0+2}" width="{pw}" height="34" rx="17" fill="#fff" stroke="{col}" stroke-width="3"/>' + T(x + w / 2, y0 + 26, t, 20, b=1)
        if isinstance(a, str):
            for i, l in enumerate(a.split('\n')): b += T(x + 24, y0 + 78 + i * 34, l, 21, a='start')
        else:
            for i, f in enumerate(a):
                cx = x + w * (i + .5) / len(a); s = min(size, w / len(a) - 10)
                b += g(f, cx - s / 2, mid - s / 2 + 2, s) + T(cx, y0 + H - 18, f, 20 if len(f) * 20 < w / len(a) - 4 else 17)
        x += w + gap
    return b
C = ('#b89a5c', '#fbf6ea')
svg('hozon', 920, 440, groups(*C, [('乾燥させる', ['乾しいたけ', '干物', '乾めん'], 3), ('塩漬け・砂糖漬けにする', ['梅干し', 'ジャム'], 2.1)], 0, 216)
    + groups(*C, [('くん製にする', ['ソーセージ・ハム'], 1.5), ('密封し、加熱する', ['瓶詰', '缶詰', 'レトルト食品'], 3), ('温度を下げる', ['冷凍食品'], 1.3)], 224, 216))
C = ('#4fb3bf', '#eef9fa')
svg('aji', 920, 440, groups(*C, [('微生物の働きを利用したもの', ['パン', '納豆', 'ヨーグルト', '酢'], 4), ('特定の成分を分離したもの', ['油', '片栗粉', '豆乳'], 3)], 0, 216)
    + groups(*C, [('コピー食品', ['かに風味かまぼこ', 'こんにゃくめん'], 1), ('コピー食品とは', '別の食材を用いて、ある食品に\n似せて作ったもの。', 1)], 224, 216))
C = ('#e98a5a', '#fdf2ec')
svg('tema', 920, 300, groups(*C, [('インスタント食品', ['即席めん', '粉末スープ'], 1), ('調理済み食品', ['弁当・そうざい', 'カット野菜'], 1)], 0, 300, 170))

# 食品表示の例（架空の商品）
rows = [('名称', ['クラッカー'], 1), ('原材料名', ['小麦粉（国内製造）、植物油脂、砂糖、チーズ、', '乾燥にんじん、食塩／膨張剤、調味料（アミノ酸等）、', '（一部に小麦・乳成分を含む）'], 2), ('内容量', ['80g'], 5),
        ('賞味期限', ['2027.10.31'], 6), ('保存方法', ['直射日光、高温多湿を避けて保存してください'], 7), ('製造者', ['○○食品株式会社　○○県○○市○○町1-2-3'], 8)]
b = '<rect x="2" y="2" width="556" height="396" fill="#fff" stroke="#3b2f25" stroke-width="3"/>'; y = 2
for k, ls, n in rows:
    h = 30 + 28 * len(ls)
    b += f'<rect x="2" y="{y}" width="112" height="{h}" fill="#f6e9dc" stroke="#3b2f25" stroke-width="1.5"/><rect x="114" y="{y}" width="444" height="{h}" fill="none" stroke="#3b2f25" stroke-width="1.5"/>' + T(58, y + h / 2 + 7, k, 19, b=1)
    for i, l in enumerate(ls): b += T(124, y + 36 + 28 * i - (0 if len(ls) > 1 else 0), l, 17, a='start')
    y += h
H = y + 4; b = b.replace('height="396"', f'height="{y-2}"')
b += f'<rect x="584" y="2" width="334" height="{y-2}" fill="#fff" stroke="#3b2f25" stroke-width="3"/><rect x="584" y="2" width="334" height="62" fill="#f6e9dc" stroke="#3b2f25" stroke-width="1.5"/>' + T(751, 28, '栄養成分表示', 19, b=1) + T(751, 52, '1袋（80g）当たり', 16)
for i, (k, v) in enumerate([('エネルギー', '389kcal'), ('たんぱく質', '7.2g'), ('脂質', '16.0g'), ('炭水化物', '54.0g'), ('食塩相当量', '1.2g')]):
    yy = 64 + i * (y - 64) / 5; hh = (y - 64) / 5
    b += f'<path d="M584 {yy+hh} H918" stroke="#3b2f25" stroke-width="1.2"/>' + T(604, yy + hh / 2 + 7, k, 19, a='start') + T(898, yy + hh / 2 + 7, v, 20, b=1, a='end')
svg('hyoji', 920, H, b)

# 見比べる2つのロールパン（架空の商品）。24ページめで、入力欄の上に置く
W, K, LN = 452, 82, 'stroke="#3b2f25" stroke-width="1.3"'
def package(x, mark, name, col, raw, vol, date, nut):
    b = f'<path d="M{x+2} 40 V14 q0 -12 12 -12 h{W-28} q12 0 12 12 V40 z" fill="{col}"/><circle cx="{x+26}" cy="21" r="15" fill="#fff"/>' + T(x + 26, 28, mark, 20, col, 1)
    b += T(x + 52, 28, name, 20, '#fff', 1, 'start')
    for i in range(3): b += f'<ellipse cx="{x+W-108+i*38}" cy="22" rx="17" ry="11" fill="#d9963f" stroke="#fff" stroke-width="2"/><path d="M{x+W-116+i*38} 18 q8 -5 16 0" fill="none" stroke="#f6d08c" stroke-width="2.5"/>'
    y = 40
    def cell(cx, w, h, k, ls, bold=0):
        r = f'<rect x="{cx}" y="{y}" width="{K}" height="{h}" fill="#f6e9dc" {LN}/><rect x="{cx+K}" y="{y}" width="{w-K}" height="{h}" fill="#fff" {LN}/>' + T(cx + K / 2, y + h / 2 + 6, k, 15.5, b=1)
        for i, l in enumerate(ls): r += T(cx + K + 8, y + (h - 21 * len(ls)) / 2 + 16 + 21 * i, l, 16, b=bold, a='start')
        return r
    w = W - 4; x0 = x + 2
    b += cell(x0, 200, 27, '名称', ['パン']) + cell(x0 + 200, w - 200, 27, '内容量', [vol]); y += 27
    b += cell(x0, w, 69, '原材料名', raw); y += 69
    b += cell(x0, w, 27, '消費期限', [date], 1); y += 27
    b += cell(x0, w, 27, '保存方法', ['直射日光、高温多湿を避けて保存']); y += 27
    b += cell(x0, w, 27, '製造者', ['○○製パン株式会社　○○県○○市' if mark == 'A' else '△△食品株式会社　△△県△△市']); y += 27
    b += f'<rect x="{x0}" y="{y}" width="{K}" height="46" fill="#f6e9dc" {LN}/><rect x="{x0+K}" y="{y}" width="{w-K}" height="46" fill="#fff" {LN}/>' + T(x0 + K / 2, y + 19, '栄養成分', 15.5, b=1) + T(x0 + K / 2, y + 38, '1個当たり', 14)
    cw = (w - K) / 5
    for i, (k, v) in enumerate(zip(('エネルギー', 'たんぱく質', '脂質', '炭水化物', '食塩相当量'), nut)):
        b += T(x0 + K + cw * (i + .5), y + 18, k, 13.5) + T(x0 + K + cw * (i + .5), y + 38, v, 16.5, b=1)
    return b
svg('rollpan', 920, 266, package(0, 'A', 'バターロール', '#c2502a', ['小麦粉（国内製造）、砂糖、バター、卵、', '脱脂粉乳、パン酵母、食塩、', '（一部に小麦・卵・乳成分を含む）'], '6個', '4月12日', ('108kcal', '3.0g', '3.6g', '16.0g', '0.3g'))
    + package(468, 'B', 'ソフトロール', '#2f7f8a', ['小麦粉（国内製造）、糖類、マーガリン、', '植物油脂、パン酵母、食塩／乳化剤、', '酢酸Na、香料、（一部に小麦・大豆を含む）'], '4個', '4月15日', ('96kcal', '2.9g', '1.9g', '16.9g', '0.4g')))
