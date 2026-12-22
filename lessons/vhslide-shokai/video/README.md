# VHSlide 紹介動画（約5分）

VHSlide 0.212.0 を実際に動かして録画した画面に、章タイトル・字幕・読み上げ音声を付けた紹介動画です。構成は紹介スライドと同じ「7つの柱」です。

- 音声：Open JTalk（音響モデル「メイ」© 名古屋工業大学、CC BY 3.0）。動画の最後にクレジットを入れています。
- `読み原稿.txt`：字幕と同じ文。自分の声で録り直すときに使います。
- 動画ファイル（`VHSlide紹介動画.mp4`、約27MB）は大きいため、リポジトリには入れていません（`.gitignore`）。

## 作り直し方

1. `record/` の録画スクリプトで画面を録画する（VHSlide のテストサーバー `tests/cloud/server-demo.ts` を 3187 番で起動しておく）。
   `setupcloud.js` → `clips1.js map sheet` → `tejun2.js` → `app.js` → `resize.js` → `appclip.js` → `write.js` → `agg.js` → `ans.js` → `tabs.js`
2. `python3 prep.py` で読み（2番目の項目）を作り、`python3 tts.py <mei_normal.htsvoice>` で音声を作る（`apt-get install open-jtalk open-jtalk-mecab-naist-jdic`）。
3. `python3 compose.py <録画のフォルダ> <静止画のフォルダ> VHSlide紹介動画.mp4` で組み立てる（ffmpeg と Noto Sans CJK を使う）。

`script.json` の場面：`title`（章の扉）／`clip`（録画）／`image`（静止画。紹介スライドのページや `materials/v3/` の画面）。
