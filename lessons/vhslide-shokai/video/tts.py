#!/usr/bin/env python3
"""Synthesize narration lines with Open JTalk (voice: Mei, CC BY 3.0) → narration/<scene>_<n>.wav"""
import json, subprocess, sys, wave
from pathlib import Path
HERE = Path(__file__).parent
VOICE = sys.argv[1]
OUT = HERE / "narration"; OUT.mkdir(exist_ok=True)
dur = {}
for sc in json.loads((HERE / "script.json").read_text()):
    for n, (_, reading) in enumerate(sc["lines"]):
        w = OUT / f"{sc['id']}_{n}.wav"
        subprocess.run(["open_jtalk", "-x", "/var/lib/mecab/dic/open-jtalk/naist-jdic", "-m", VOICE,
                        "-r", "1.0", "-fm", "1", "-a", "0.55", "-ow", str(w)], input=reading.encode(), check=True)
        with wave.open(str(w)) as f:
            dur[f"{sc['id']}_{n}"] = f.getnframes() / f.getframerate()
(OUT / "durations.json").write_text(json.dumps(dur, indent=1))
print(len(dur), "lines", round(sum(dur.values()), 1), "s")
