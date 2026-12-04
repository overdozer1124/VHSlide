# VHSlide 埋め込みアプリの約束（第1版）

VHSlide のスライドに埋め込んだ Web アプリ（自作の HTML アプリなど）が、生徒の操作の結果を**ワークシートの回答欄**に保存するための約束です。どのアプリ・教科でも同じ約束で使えます。

- 先生は、配置したアプリの「出力」ごとに、サイドバーの「回答欄を追加して結びつける」で、その出力専用の回答欄をワークシートに新規に追加します。追加しなければ何も保存しません。
- 生徒はアプリを操作するだけです。結果は結びつけた回答欄に自動で保存され、ふつうの回答と同じように、授業コンソールの回答一覧・集計・CSV・回答スライドの共有・学びの記録に出ます。
- アプリにできるのは「結びつけられた欄に、操作している生徒本人の値を書く」「本人の保存済みの値を読む」ことと、先生が有効にした場合の「本人の途中状態を保存し、読み直す」（9章）ことだけです。他の欄・他の生徒・他の作品には書けず、読めません。

AI にアプリを作らせるときは、[embed-apps-prompt.md](embed-apps-prompt.md) をそのまま渡せます。

## 1. 橋渡しスクリプトを読み込む

```html
<script src="https://（VHSlide のアドレス）/v1/embed-bridge.js"></script>
```

- `VHSlideEmbed` を使うアプリ自身のスクリプトより**前に**読み込みます。
- 「（VHSlide のアドレス）」は、いつも使っている VHSlide のアドレスです（例：`https://vhslide.example.org`）。VHSlide の「アプリを追加」画面に、そのまま貼れる1行が表示されます。
- VHSlide の「アプリを追加」から**アップロードした HTML には、自動で入ります**（`<head>` の先頭に入るので、アプリのスクリプトからそのまま使えます。書いてあっても二重には働きません）。
- 単独で開いたとき（埋め込まれていないとき）も `VHSlideEmbed` は使えますが、何も送りません。アプリはそのまま動きます。
- 以前の住所 `https://vhslide-textmine.overdozer1124.workers.dev/v1/embed-bridge.js` はサムネイル（画面の撮影）だけに対応した版です。回答欄への保存には、上の VHSlide の住所を使ってください。

スクリプトを読み込んだアプリは、VHSlide に置いたとき自分の画面を撮影して、全体マップのサムネイルにします（以前からの機能）。

## 2. 最小の例

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <title>ふりかえり</title>
  </head>
  <body>
    <textarea id="memo" rows="4" cols="40"></textarea>
    <script src="https://（VHSlide のアドレス）/v1/embed-bridge.js"></script>
    <script>
      // 1) 出力を宣言する
      VHSlideEmbed.declare({
        app: { name: "ふりかえり" },
        outputs: [{ key: "memo", label: "ふりかえりの文章", type: "text" }],
      });
      // 2) 保存済みの値を受け取って画面に戻す
      VHSlideEmbed.onReady(function (info) {
        var o = info.outputs.memo;
        if (o && o.linked && typeof o.value === "string" && !memo.value)
          memo.value = o.value;
      });
      // 3) 入力が変わるたびに送る（1秒ほどまとめて送られる）
      memo.addEventListener("input", function () {
        VHSlideEmbed.send("memo", memo.value);
      });
    </script>
  </body>
</html>
```

## 3. 値の種類と、作られる回答欄

| 種類 `type` | 送る値                                                      | 作られる欄             | 決まり                                                                                    |
| ----------- | ----------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------- |
| `text`      | 文字列                                                      | 記述                   | 2000字まで                                                                                |
| `image`     | `data:image/png;base64,…` または `data:image/jpeg;base64,…` | 自由入力               | 200万字まで。VHSlide が 16:9 の JPEG に縮小・変換して保存する。空文字 `""` で未回答に戻す |
| `choice`    | 文字列（欄の選択肢の文言の1つ）                             | 選択（1つ）            | 選択肢に無い文言は保存しない。`null` または `""` で未回答                                 |
| `choices`   | 文字列の配列                                                | 選択（複数）           | 選択肢に無い文言・重複は保存しない。10個まで                                              |
| `check`     | `true` / `false`                                            | チェック               |                                                                                           |
| `order`     | 文字列の配列（欄の選択肢すべてを並べ替えたもの）            | 並べ替え               | 欄の選択肢と同じ集合。`[]` で未回答                                                       |
| `numbers`   | 整数（または `null`）の配列                                 | レーダーチャート       | 個数は「軸の数×系列の数」、値は欄の最小〜最大の整数。`[]` で未回答                        |

- 保存先の欄は、出力ごとに新規に作られます（既存の欄は使いません）。作られる欄の種類は出力の種類で決まります（`text`→記述、`image`→自由入力、`choice`→選択（1つ）、`choices`→選択（複数）、`check`→チェック、`order`→並べ替え、`numbers`→レーダーチャート）。
- `choice` / `choices` / `order` の出力は、宣言に `options`（アプリが送る選択肢の文言の並び）を付けると、その文言がそのまま新しい欄の選択肢になります。付けないと仮の選択肢（「選択肢1」「選択肢2」）が入り、先生がワークシートで直すまで値は保存されません。
- `numbers` の出力は、宣言に `axes`（項目名の並び）・`series`（系列名の並び）・`min` / `max`（数値の範囲）を付けると、その形のレーダーチャートの欄が作られます。付けないと仮の項目（3項目・0〜5）が入ります。
- 長すぎる・形の違う値は、**切り詰めずに保存しません**（`error` で知らせます）。
- 選択肢は文言で送ります。先生が欄の選択肢の文言を変えると、古い文言は保存できなくなります。アプリの選択肢と欄の選択肢の文言をそろえてください。
- 理由欄（「理由も書く」）には、アプリからは書けません。

## 4. メッセージ

すべてのメッセージは `{ type: "vhslide-embed:…", version: 1, … }` の形で、`window.parent.postMessage` で送られます。橋渡しスクリプトの便利関数（5章）を使えば、直接書く必要はありません。知らない `type` や、新しい `version` のメッセージは無視してください（VHSlide も無視します）。

### 4.1 アプリ → VHSlide

```js
// 出力の宣言。読み込み後に送る。何度送ってもよい（そのたびに ready が返る）。
{ type: "vhslide-embed:hello", version: 1,
  app: { name: "アプリの名前" },                 // 任意。60字まで
  outputs: [ { key: "summary", label: "まとめ（文章）", type: "text" },
             { key: "chart",   label: "グラフの画像",   type: "image" },
             { key: "season",  label: "好きな季節",   type: "choice",
               options: ["春", "夏", "秋", "冬"] },        // 任意：新しい欄の選択肢になる
             { key: "rating",  label: "自己評価",     type: "numbers",
               axes: ["集中", "協力", "工夫"],              // 任意：新しい欄の項目になる
               series: ["自分"], min: 1, max: 5 } ],        // 任意：系列名と範囲
  wantsState: false }                             // 途中状態の保存（9章）を使いたいか

// 結果の送信。入力が変わるたびに送ってよい（同じ key は約1秒まとめて最後の値を保存）。
{ type: "vhslide-embed:output", version: 1, key: "summary", value: "…" }

// 途中状態の保存（9章。ready.stateSupported が true のときだけ受け付ける）
{ type: "vhslide-embed:state-save", version: 1, state: "<文字列。UTF-8 で 64KBまで>" }
```

- `key`：英数字・`_`・`-` で 1〜40字。アプリが自由に決めます。1つのアプリで10個まで。
- `label`：先生のサイドバーに出る名前（60字まで。無ければ `key`）。
- 宣言の全体は 20,000字まで。形の合わない出力の宣言は外されます。

### 4.2 VHSlide → アプリ

```js
// hello への返事。結びつけ・受付状態・立場が変わったときにも送られる。
{ type: "vhslide-embed:ready", version: 1,
  role: "respondent",          // respondent=回答する生徒 / host=先生の編集・発表 / viewer=それ以外 / reviewer=先生が授業コンソールで生徒の状態を見ている
  readonly: false,             // true のときは入力できない表示にする（reviewer で true）
  // subject: { name: "…" },   // reviewer のときだけ。見ている生徒の表示名
  writable: true,              // いま保存できるか（回答欄か途中状態のどちらかに。出力ごとは outputs[key].writable）
  accepts: ["text","image","choice","choices","check","order","numbers"], // この VHSlide が受け付ける値の種類
  outputs: {
    summary: { linked: true, writable: true, fieldKind: "text", value: "…本人の保存済みの値…" },
    chart:   { linked: false }
  },
  stateSupported: true,        // この要素で途中状態の保存が有効か（先生が「途中状態を保存する」をオンにした要素で true）
  state: "…" }                 // 本人の保存済みの途中状態（あるときだけ。reviewer ではその生徒の途中状態）

// 保存の結果
{ type: "vhslide-embed:saved", version: 1, key: "summary" }
{ type: "vhslide-embed:state-saved", version: 1 }       // 途中状態の保存を受け付けた
{ type: "vhslide-embed:error", version: 1, key: "summary",
  reason: "too-long" | "type-mismatch" | "not-writable" | "not-linked" | "rate-limited" | "invalid" }
```

- `state`：`stateSupported` が `true` で、本人の途中状態が保存されているときだけ入ります（`saveState` で送った文字列）。
- `outputs[key].value` は、**回答している生徒本人の**保存済みの値です（送るときと同じ形）。先生の編集・発表の画面や未ログインの人には値は入りません。先生が授業コンソールで生徒の状態を見ているとき（`reviewer`）だけは、その生徒の値と途中状態が入ります。
- `saved` は「回答欄への保存を受け付けた」という知らせです。サーバーへの送信は、ふつうの回答と同じ自動保存で行われます（通信が切れても、つながったときに送られます）。
- `hello` を送らないアプリには、VHSlide は何も送りません（今までどおり動きます）。

### 4.3 error の理由

| `reason`        | 意味                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| `not-linked`    | その出力に保存先の回答欄が結びつけられていない（宣言していない key、欄が消えた・種類が合わない場合も） |
| `not-writable`  | いまは保存できない（先生の画面、未ログイン、ワークシートの受付が閉じている など）                      |
| `type-mismatch` | 値の型が宣言した種類と違う（`text` に数値を送った など）                                               |
| `invalid`       | 選択肢に無い文言、範囲外の数値、形の違う画像 など                                                      |
| `too-long`      | 長すぎる・大きすぎる（記述は2000字、画像は変換後に既存の上限に収まらない）                             |
| `rate-limited`  | 送信が多すぎる（下の上限）                                                                             |

## 5. 橋渡しスクリプトの便利関数

```js
VHSlideEmbed.declare({ outputs: [...], wantsState: false, app: { name: "…" } });
VHSlideEmbed.onReady(function (info) { /* info は ready の中身 */ });
VHSlideEmbed.send("summary", "…");   // 1秒ほどまとめて送る。保存できない・結びつけの無い出力は送らない
VHSlideEmbed.onSaved(function (msg) { /* msg.key */ });
VHSlideEmbed.onError(function (msg) { /* msg.key, msg.reason */ });
VHSlideEmbed.saveState(JSON.stringify(state)); // 途中状態。info.stateSupported と info.writable が true のときだけ送られる
VHSlideEmbed.onStateSaved(function (msg) { /* 途中状態の保存を受け付けた */ });
VHSlideEmbed.flush();                // まとめている値をすぐ送る
VHSlideEmbed.info();                 // 最後の ready（まだなら null）
VHSlideEmbed.embedded;               // 埋め込まれているか
```

- `declare` は、`ready` が届くまで数回 `hello` を送り直します。
- `send` は、`ready` が届く前に呼んでもかまいません（届いたあとで送られます）。
- 生の `postMessage` だけでも同じことができます（4章）。

## 6. 上限と安全

- 同じアプリ・同じ `key` の送信は、約1秒まとめて最後の値だけを保存します。保存は1つのアプリにつき1分あたり40回まで、受け取るメッセージは1分あたり600件までです。
- VHSlide は、送り主がそのアプリの枠であること（`event.source`）と、送り元の origin（アップロードしたアプリは `"null"`、URL のアプリはその URL の origin）を確かめます。
- 保存するのは、ログインしている生徒が、いま開いている作品の、受付中のワークシートに回答できるときだけです。先生の編集・発表・プレビュー、サムネイル、回答の共有表示、未ログインの人、受付の閉じたワークシートでは保存しません。
- 保存は、ふつうの回答と同じ経路で行われ、サーバー（Node・Cloudflare）でも欄の定義に従って検証されます。
- VHSlide にアップロードしたアプリは、独立した origin（`null`）で動き、VHSlide の画面やログイン情報には触れられません。ブラウザの保存領域（localStorage など）も使えません。

## 7. よくある質問

**保存されません。**

- 先生のサイドバーの「回答欄への保存」で、その出力の回答欄を追加していますか。`ready.outputs[key].linked` が `true` か確かめてください。
- ワークシートの受付を開始していますか（下書き・受付終了では保存しません）。
- 選択肢の文言が、欄の選択肢と完全に同じですか。
- `VHSlideEmbed.onError` で理由を確かめてください。

**先生の画面で操作しても保存されません。**
先生（作品の持ち主）の編集・発表の画面では保存しません（`role: "host"`）。生徒としてログインした別のブラウザで確かめてください。

**サイドバーに出力が出ません。**
編集画面でアプリが読み込まれ、`hello` が届くと出ます。アプリを一度表示してください。`hello` を送らないアプリには「このアプリは回答欄への保存に対応していません」と出ます。

**ページを移って戻ったら、入力が消えました。**
アップロードしたアプリはページを移ると最初から読み込み直されます。`onReady` で `outputs[key].value` を受け取り、画面に戻してください（2章の例）。入力の途中の状態をそのまま残したいときは、途中状態の保存（9章）を使います。先生が有効にしていない要素では使えないので、ファイルへの保存・読み込みなどの手段も残しておくと安心です。

**途中状態（`saveState`）は使えますか。**
先生がその埋め込みアプリのサイドバーで「途中状態を保存する」をオンにした要素で使えます（`ready.stateSupported` が `true`）。9章を見てください。

## 8. 互換のための決まり

- アプリは `ready.accepts` を見て、受け付けられない種類の出力を送らないでください。
- 新しい値の種類は、3章の表に行を足す形で増やします（`version` は 1 のまま。`accepts` で判断できます）。
- 新しい機能は新しい `type` で足します。既存の `type` の意味は変えません。
- 知らない `type`・知らないキー・新しい `version` は無視してください。

## 9. 途中状態の保存

回答欄とは別に、アプリの入力の途中（JSON など、画面を作り直せるデータ）を、**生徒本人・作品・埋め込み要素ごとに1つの文字列**として保存できます。回答欄に機械向けの文字を混ぜずに、ページを移って戻ったときや次の授業で、続きから使えるようにするためのものです。

- 先生が、埋め込みアプリのサイドバーで「途中状態を保存する」をオンにした要素だけで使えます（既定はオフ）。オンの要素では `ready.stateSupported` が `true` になります。
- 保存できるのは、ログインして作品に参加している生徒本人（`role: "respondent"`）だけです。先生の編集・発表・プレビュー、サムネイル、未ログインの人、先生が見ているとき（`reviewer`）には保存しません。
- 生徒がアプリを開くと、`ready.state` に本人の保存済みの途中状態が入ります。最初の `ready` で一度だけ復元してください。
- `VHSlideEmbed.saveState(文字列)` は、入力が変わるたびに呼んでかまいません。VHSlide が約2秒まとめて最後の値だけを保存します。空文字 `""` を送ると、保存済みの途中状態を消します。
- 大きさは **UTF-8 で 64KB まで**です。超えるものは保存せず、`error`（`target: "state"`、`reason: "too-long"`）で知らせます。
- 保存の結果は `{ type: "vhslide-embed:state-saved" }`、保存できないときは `{ type: "vhslide-embed:error", key: "", target: "state", reason }` が届きます（`reason` は 4.3 と同じ）。
- 頻度の上限：1つのアプリにつき1分あたり30回、1人あたり1分あたり120回（サーバー）まで保存します。1人が1つの作品で持てる途中状態は40個（埋め込み要素40個分）までです。
- 生徒の画面では、途中状態を保存するアプリの近くに「このアプリの入力は保存され、先生も見ることができます」と表示されます。
- 途中状態を読めるのは、生徒本人と、その作品のワークシートの回答一覧を見られる先生（作品の持ち主）だけです。ほかの生徒・ゲストは読めません。権限は画面だけでなくサーバー（Node・Cloudflare）でも確かめます。
- 作品を完全に削除すると、途中状態も消えます。ワークシートを削除しても、途中状態は消えません（ワークシートとは別に、埋め込み要素ごとに持つため）。

### 9.1 先生が生徒の途中状態を見る

先生は授業コンソールの「学びの記録」で生徒を選ぶと、途中状態を保存するアプリごとに「途中状態あり（最終保存時刻）」または「途中状態なし」を確かめられ、「アプリで見る」でそのアプリを大きく開けます。このときアプリには次の `ready` が届きます。

```js
{ type: "vhslide-embed:ready", version: 1,
  role: "reviewer", readonly: true, writable: false,
  subject: { name: "生徒の表示名" },
  outputs: { summary: { linked: true, writable: false, fieldKind: "text", value: "…その生徒の値…" } },
  stateSupported: true,
  state: "…その生徒の途中状態…" }
```

- アプリは、その生徒の画面を再現し、入力できない「見るだけ」の表示にしてください（例：上部に「◯◯さんの入力（見るだけ）」）。
- 見ている間、アプリから `output`・`state-save` が送られても、VHSlide は受け付けません（生徒の記録は先生の操作で変わりません）。`readonly` を見ないアプリでも同じです。

