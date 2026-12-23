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
