#!/usr/bin/env python3
"""Fill each line's reading (2nd item) from its display text, spelling out words Open JTalk misreads."""
import json
from pathlib import Path
P = Path(__file__).parent / "script.json"
SUB = [("VHSlide（ブイエイチスライド）", "ブイエイチスライド"), ("VHSlide", "ブイエイチスライド"), ("Googleスライド", "グーグルスライド"),
       ("HTML", "エイチティーエムエル"), ("CSV", "シーエスブイ"), ("Yチャート", "ワイチャート"), ("AI", "エーアイ"), ("Claude", "クロード"),
       ("Gemini", "ジェミニ"), ("1行", "いちぎょう"), ("1時間分", "いちじかんぶん"), ("1時間", "いちじかん"), ("1枚", "いちまい"), ("1年間", "いちねんかん"),
       ("1つ", "ひとつ"), ("7つ", "ななつ"), ("3ステップ", "みっつのステップ"), ("一人一人", "ひとりひとり"), ("行や", "ぎょうや"),
       ("今日の行", "きょうのぎょう"), ("自分の行", "じぶんのぎょう"), ("行・列", "ぎょう、れつ"), ("帳票", "ちょうひょう"), ("工程", "こうてい"), ("端末", "たんまつ"),
       ("手描き", "てがき"), ("担当", "たんとう"), ("集合", "しゅうごう"), ("・", "、")]
S = json.loads(P.read_text())
for sc in S:
    for ln in sc["lines"]:
        r = ln[0]
        for a, b in SUB:
            r = r.replace(a, b)
        ln[1] = r
P.write_text(json.dumps(S, ensure_ascii=False, indent=1))
