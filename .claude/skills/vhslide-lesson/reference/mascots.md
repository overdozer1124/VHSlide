# 教科・単元別のマスコット

一覧画像は examples/mascots-preview.png を参照。
設定カードには候補を日本語で一つ示す。指定がなければ subject に教科、unit に具体的な単元名、mascot に auto を使う。例は `{"subject":"理科","unit":"電流と電圧","mascot":"auto"}`。複数学年や教科を扱う場合は lessons の各要素にも指定できる。技術・家庭は「技術分野」「家庭分野」を明記する。

自動選択は scripts/subjects.mjs の語句照合。単元、教科の順で探し、不明なら本を使う。候補が合わないときは下表のキーで直接指定する。CLIの --mascot、各lessonのmascot、作品のmascotの順に優先する。なしは none。表の分類を越えて選んでもよい。たとえば英語での買い物は wallet を使える。

同じ単元は同じキャラを使う。素材が合わない場合は授業用の専用キャラを画像生成し、reference/spec-format.md の image 指定で使う。にんじん以外の追加ポーズは必要なときだけ原画を参照して作成する。キャラを正確な実験図や教材写真の代用にしない。

| 教科 | 単元例とキー |
|---|---|
| 国語・書写 | 読書 `book` ／ 古典 `scroll` ／ 書写 `brush` ／ 作文 `letter` ／ 語彙 `dictionary` ／ 平安文学 `heian` ／ 漢文 `bunjin` |
| 算数・数学 | 図形 `triangle` ／ 立体 `cube` ／ 分数 `pie` ／ 関数 `graph` |
| 社会 | 地理 `globe` ／ 武士 `helmet` ／ 公民 `court` ／ 交通 `bus` |
| 理科① | 電流 `bulb` ／ 磁界 `magnet` ／ 天体 `planet` ／ 地層 `volcano` ／ 天気 `cloud` ／ 結晶 `snow` ／ 水 `drop` |
| 理科② | 化学 `flask` ／ 細胞 `microscope` ／ 昆虫 `butterfly` ／ 動物 `whale` ／ 受粉 `flower` ／ 発芽 `sprout` ／ 生活科 `acorn` |
| 技術・情報 | 工具 `wrench` ／ 木工 `planeiron` ／ 伝統工芸 `kokeshi` ／ 回路 `chip` ／ 制御 `robot` |
| 家庭 | 食生活 `onigiri` ／ 食品 `ninjin` ／ 被服 `thread` ／ 住生活 `house` ／ 消費 `wallet` ／ 保育 `bear` ／ 成長 `hiyoko` |
| 保健体育 | サッカー `soccer` ／ バスケ `basketball` ／ 陸上 `shoe` ／ 健康・道徳 `heart` |
| 音楽 | 鑑賞 `note` ／ 弦楽器 `guitar` ／ リズム `drum` ／ 合唱 `frog` |
| 美術・図工 | 絵画 `palette` ／ 造形 `vase` ／ 写真 `camera` ／ 素描 `pencil` |
| 外国語・活動 | 英語・旅行 `plane` ／ 会話・学活 `speech` ／ 進路 `compass` ／ 総合・探究 `lens` ／ 汎用 `blob` |
