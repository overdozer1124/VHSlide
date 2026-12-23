#!/usr/bin/env python3
"""app-src/ の部品と art.py の絵を1つにまとめて app/*.html を作る。"""
import json, re
from art import A
rd = lambda n: open('app-src/' + n, encoding='utf-8').read()
for n in ('nakama-wake', 'hyoji-check'):
    s = rd(n + '.html')
    used = {k: v for k, v in A.items() if f'"{k}"' in s}
    s = s.replace('/*COMMON_CSS*/', rd('common.css')).replace('/*COMMON_JS*/', rd('common.js')).replace('/*ART*/', json.dumps(used, ensure_ascii=False))
    open(f'app/{n}.html', 'w', encoding='utf-8').write(s); print(n, len(s) // 1024, 'KB', len(used))
