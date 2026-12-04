# 制作指示書：埋め込みアプリの結果を回答欄へ保存する（汎用の「アプリ↔ワークシート」橋渡し）

作成：2026-12-04（同日改訂：特定のアプリ専用ではなく、今後埋め込むアプリ全般に対応する設計へ）
依頼：ODNさん（方式③で進める決定）
対象：VHSlide 本体（フロント・Nodeサーバー・Cloudflare）、アプリ作者向けの公開仕様と見本、最初の対応アプリ `lessons/katei-kondate/app/kondate-keisan.html`

## 0. 最重要の方針

**この仕組みは、献立アプリ専用にしない。** 先生や外部の作者が今後作る・埋め込むどのアプリでも、同じ約束（プロトコル）で、生徒の結果を回答欄に保存できるようにする。

- VHSlide 側に、特定のアプリ・教科・単元の知識を入れない（アプリ名や献立・食品群などの語を本体のコードに書かない）。
- アプリが「何を出力できるか」を自分で宣言し、先生がそれを回答欄に結びつける。結びつけ方は全アプリ共通。
- 約束には版番号を付け、今後の拡張（新しい値の種類・新しい要求）を、古いアプリを壊さずに足せるようにする。
- 献立アプリは「最初の対応例」にすぎない。完了の確認は、献立アプリに加えて、性質の違う見本アプリでも行う。

## 1. 背景（VHSlide 0.181.0 で確認した現状）

- VHSlide と埋め込みアプリのやり取りは、サムネイル用の `vhslide-embed:request-snapshot` / `vhslide-embed:snapshot` だけ（`src/SlideEmbed.tsx`、`src/embedBridgeScript.ts`）。アプリの結果を受け取る経路がない。
- 一覧・共有などの静止表示ではアプリは起動せず、プレースホルダーかサムネイル（`embed.poster`）だけ（`src/Canvas.tsx`）。サムネイルは編集者が配置したときに一度撮るだけで、生徒ごとの状態は残らない。
- アップロードしたアプリは `/api/pub/apps/<uuid>` から CSP `sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads`（allow-same-origin なし）で配信され、origin は `"null"`。localStorage も使えず、ページを移ると入力が消える。URL で登録したアプリは通常の origin で動く。
- 回答の保存は `src/AnswerStore.tsx` の `change("worksheet", sheetId, patch)` で行われ、サーバー（`server/app.ts`・`cloudflare/directory.ts`）は共有の `src/worksheets.ts` の `parseWorksheetValues` で種類ごとに検証している。

## 2. ユーザー要件（変えないこと）

- 生徒の操作は増やさない。アプリで操作すれば、結びつけた回答欄に自動で保存される。
- 先生は、配置したアプリの「出力」ごとに保存先の回答欄をサイドバーで選ぶだけ。選ばなければ今までどおり。
- 1つのアプリが複数の出力（例：まとめの文章・グラフの画像・選んだ選択肢・点数）を持てる。
- 生徒は自分の回答しか読み書きできない。アプリは他人の回答を読めない。
- 授業コンソール・回答スライドの共有・学びの記録・CSV・言葉の分析・集計は、通常の回答と同じに扱う（アプリ専用の表示を作らない）。
- AGENTS.md の要件：権限は画面だけでなく Node サーバーと Cloudflare の両方で守る。JSON の後方互換と既存クラウドデータの移行を確認する。更新履歴・バージョン・本番デプロイと公開後の確認まで行う。
- UI/UX の既存仕様（2次元ナビゲーション、フィルタ後の格子配置など）は変えない。

## 3. 全体の設計

```
アプリ（iframe）                          VHSlide（親）                         サーバー
  hello: 出力の宣言  ───────────────▶  編集画面：出力一覧をサイドバーに表示
                                        先生が 出力→回答欄 を結びつける（embed.outputs）
  ◀─────────── ready: 結びつけ・保存可否・本人の保存済みの値
  output: {key, value} ─────────────▶  検証（相手・宛先・種類・長さ・頻度）
                                        → AnswerStore.change（既存の保存経路）──▶ parseWorksheetValues（既存）
  ◀─────────── saved / error
  state-save（途中状態） ───────────▶  （第2段階）本人のアプリ状態として保存 ──▶ 新しい保存先（本人のみ）
  ◀─────────── state（読み込み時に返す）
```

## 4. 作品JSON（埋め込み要素）

`EmbedBinding` に任意のキーを追加する。

```ts
export type EmbedBinding = {
  url: string;
  poster?: string;
  /** アプリの出力と、保存先の回答欄の結びつけ。無ければ何も保存しない。 */
  outputs?: EmbedOutputLink[];
  /** 編集画面でアプリが宣言した出力の控え（アプリを起動せずにサイドバーへ出すため）。 */
  declared?: EmbedOutputDecl[];
  /** 生徒ごとのアプリの途中状態を保存するか（第2段階。既定 false）。 */
  keepState?: boolean;
};
export type EmbedOutputLink = { key: string; worksheetId: string; fieldId: string };
export type EmbedOutputDecl = { key: string; label: string; type: EmbedValueType };
export type EmbedValueType = "text" | "image" | "choice" | "choices" | "check" | "order" | "numbers";
```

- `key`：アプリが決める出力の名前（英数字・`_`・`-`、1〜40字）。1アプリ最大10出力。同じ `key` を2つの欄に結びつけてもよいが、1つの欄に結びつけられるのは1つの出力だけ。
- `parseEmbedBinding` で各キーを検証する。不正な項目の扱い（その項目だけ外すか、作品全体をエラーにするか）は、既存の任意キーの扱いに合わせ、報告に書く。
- 後方互換：古い作品にはこれらのキーが無いだけ。古い版の VHSlide で新しい作品を開いても、現行の `parseEmbedBinding` は url と poster だけを取り出すので壊れない（要テスト）。
- `docs/deck.schema.json` に追記する。
- 作品のコピー・ページの複製・「JSONを追加」・ワークシートの統合／コピーで `worksheetId` / `fieldId` が付け替わる処理を洗い出し、`responseField` と同じ規則で `outputs` も付け替える（付け替えられないものは外す）。

## 5. 値の種類と回答欄の対応

アプリが送る値の種類（`type`）と、結びつけられる回答欄の種類：

| 値の種類 | 送る値 | 結びつけられる欄 | 備考 |
| --- | --- | --- | --- |
| `text` | 文字列 | text | 2000字まで（既存の上限） |
| `image` | `data:image/(png\|jpeg);base64,…` | drawing、free | 既存の画像欄の値の形に変換して保存。容量は既存の上限 |
| `choice` | 文字列（欄の選択肢の1つ） | single | 欄の選択肢に無い値は拒否 |
| `choices` | 文字列の配列 | multiple | 同上 |
| `check` | 真偽 | checkbox | |
| `order` | 文字列の配列（欄の選択肢の並べ替え） | order | 欄の選択肢と同じ集合であること |
| `numbers` | 数値（null 可）の配列 | radar | 軸×系列の数・min/max は欄の定義に従う |

- 種類が合わない欄は、サイドバーの選択肢に出さない。
- 親側で、保存前に欄の定義に照らして検証する（`parseWorksheetValues` と同じ規則を使う。可能なら同じ関数を使う）。サーバーも既存どおり検証する。
- 理由欄（`reason`）は、アプリから書かない（v1）。
- 新しい値の種類は、この表に行を足す形で将来追加する（約束の `version` は据え置き、`hello` の `accepts` で判断できるようにする。6.3）。

## 6. 約束（プロトコル）第1版

すべてのメッセージは `{ type: "vhslide-embed:…", version: 1, … }`。未知の `type` や新しい `version` は無視する（エラーにしない）。

### 6.1 アプリ → VHSlide

```js
// 1) 出力の宣言（読み込み後に1回。何度送ってもよい）
{ type: "vhslide-embed:hello", version: 1,
  app: { name: "1日の献立 食品群計算" },            // 任意。表示用
  outputs: [ { key: "summary", label: "まとめ（文章）", type: "text" },
             { key: "chart",   label: "グラフの画像",   type: "image" } ],
  wantsState: true }                                // 途中状態の保存を使いたいか（第2段階）

// 2) 結果の送信（入力が変わるたびに送ってよい。親がまとめて保存する）
{ type: "vhslide-embed:output", version: 1, key: "summary", value: "…" }

// 3) 途中状態の保存（第2段階）
{ type: "vhslide-embed:state-save", version: 1, state: "<JSON文字列など、64KBまで>" }
```

### 6.2 VHSlide → アプリ

```js
// hello への返事と、状態が変わったとき（結びつけの変更、ワークシートの開閉など）
{ type: "vhslide-embed:ready", version: 1,
  role: "respondent" | "host" | "viewer",          // 回答者・先生・それ以外
  writable: true,                                   // いま保存できるか
  accepts: ["text","image","choice","choices","check","order","numbers"], // この版の VHSlide が受け付ける値の種類
  outputs: { summary: { linked: true, fieldKind: "text", value: "…本人の保存済みの値…" },
             chart:   { linked: false } },
  state: "…本人の保存済みの途中状態…" }            // 第2段階。無ければ省略

// 保存の結果
{ type: "vhslide-embed:saved", version: 1, key: "summary" }
{ type: "vhslide-embed:error", version: 1, key: "summary", reason: "too-long" | "type-mismatch" | "not-writable" | "not-linked" | "rate-limited" | "invalid" }
```

- 親は、アプリの読み込み完了後に `hello` を待ち、受け取ったら `ready` を返す。`hello` が来ないアプリには何も送らない（今までどおりのアプリはそのまま動く）。
- 送信先は、アップロードしたアプリ（origin `"null"`）なら `"*"`、URL のアプリならその origin（既存のスナップショットと同じ `uploaded` 判定を使う）。
- 値（`value`・`state`）は本人のものだけを渡す。先生の画面（`role: "host"`）では、値は空、`writable: false`。

### 6.3 互換のための決まり

- アプリは `ready.accepts` を見て、受け付けられない種類の出力を送らない。
- VHSlide は、知らない `key` や結びつけの無い `key` の `output` を `not-linked` で返すだけにする。
- 今後の拡張（例：先生だけがクラスの集計を受け取る、など）は新しい `type` を足す。既存の `type` の意味は変えない。

## 7. 受け取り側の検証（`SlideEmbed.tsx` など。必須）

1. `event.source === iframe.contentWindow`。origin は、アップロードしたアプリなら `"null"`、URL のアプリなら `new URL(url).origin` と一致。
2. `output` の `key` が `embed.outputs` に結びつけられており、その回答欄が**いま開いている作品のワークシート**に実在し、値の種類が欄の種類に合う（5章の表）。
3. 見ている人が回答者：`worksheets.enabled`、`binding.deckId === worksheets.deckId`、ワークシートが開いている（`status === "open"`）、`!worksheets.readOnly`。先生（ホスト）の編集画面・プレビュー・サムネイル・ゲスト・読み取り専用では保存しない。
4. 値の検証：5章の表と欄の定義（選択肢・軸・上限）に従う。長すぎる・形式が違う値は切り詰めずに拒否し、`error` で知らせる。
5. 頻度：同じ要素・同じ `key` からの送信は約1秒まとめて最後の値を保存。要素ごとに1分あたりの上限を設ける。`hello` の大きさ（出力数・ラベル長）にも上限。
6. 保存は既存の経路：`useAnswers().change("worksheet", sheetId, { [fieldId]: value })`（必要なら `flush`）。新しい回答APIは作らない。
7. 保存したら、既存の保存表示（またはアプリ枠の端の小さな表示）で「アプリの結果を回答欄に保存しました」と知らせる。
8. 1つのスライドに複数のアプリがあっても、それぞれ独立に動く。

## 8. 途中状態の保存（第2段階。設計は今決め、実装は別リリースでもよい）

献立アプリのように「入力の途中」を残したいアプリは多い。回答欄に機械向けの文字を混ぜると、コンソールの表示や言葉の分析を汚すので、**回答とは別に**持つ。

- 保存先：回答者本人・作品・埋め込み要素（`deckId` + 要素ID）ごとに1つの文字列（64KBまで）。本人だけが読み書きできる。先生も読めない（必要になったら別途検討）。
- サーバー：Node と Cloudflare の両方に同じ保存・読み出しを足す（本人の確認・作品の閲覧権限・大きさの上限・頻度の上限）。クラウドの既存データに影響しない新しい保存先にする。作品やワークシートを削除したときの後始末も決める。
- 先生が要素ごとに `keepState` を有効にしたときだけ使う（既定は無効）。
- 第1段階だけで出す場合、`ready.state` は送らず、`hello.wantsState` は無視する。アプリはファイル保存などの代わりの手段を残す。

## 9. 編集画面（サイドバー）

`src/FormSidebarEditor.tsx` の埋め込みアプリの部分に「回答欄への保存」を足す。

- 編集画面でアプリが動いて `hello` を送ってきたら、宣言された出力を `embed.declared` に控え、出力ごとに行を出す：「出力名（種類）→［保存しない／この作品のワークシートの合う欄…］」。
- `hello` を送らないアプリには「このアプリは回答欄への保存に対応していません」と出し、作者向けの説明（10章）へのリンクを付ける。
- 結びつけ先の欄が消えたり種類が変わったりしたら「回答欄が見つかりません」と出し、保存しない。
- 「途中状態を保存する」（第2段階）のチェック。
- 「アプリを追加」画面（`EmbedPanel.tsx`）の説明にも、回答欄への保存の書き方を追記する。

## 10. アプリ作者向けの公開仕様・橋渡しスクリプト・見本

今後のアプリ作りの土台になるので、本体と同じリリースで用意する。

- **公開仕様**：`docs/embed-apps.md`（新規）。6章の約束、値の種類（5章）、上限、安全面、最小の例、よくある質問（保存されないとき、先生の画面で保存されない理由など）。先生が自分でアプリを作るときや、AI にアプリを作らせるときに渡せる文章にする。
- **橋渡しスクリプト**：`src/embedBridgeScript.ts`（アップロードしたアプリにはサーバーが `withEmbedBridge` で自動で入れる）に便利関数を足す。生の `postMessage` だけでも動くこと。
  ```js
  VHSlideEmbed.declare({ outputs: [...], wantsState: true });
  VHSlideEmbed.onReady((info) => { /* writable, outputs[key].value, state */ });
  VHSlideEmbed.send("summary", "…");        // 1秒程度まとめて送る
  VHSlideEmbed.saveState(JSON.stringify(s)); // 第2段階
  ```
- 外部URLのアプリ向けの `https://vhslide-textmine.overdozer1124.workers.dev/v1/embed-bridge.js` の配信元を確認し、同じ内容に更新する（別のワーカー・リポジトリなら手順を記録。届かなければ保留して報告）。
- **見本アプリ**：`public/samples/` などに、性質の違う小さな見本を2つ以上置き、E2E でも使う。
  - 例A：文章＋画像の出力（簡単な表とグラフ）
  - 例B：選択肢・チェック・並べ替え・数値（`choice`/`choices`/`check`/`order`/`numbers`）を出すクイズや評価のアプリ
- `vhslide-lesson` スキル（`.claude/skills/vhslide-lesson/`）の `reference/vhslide-features.md` に新機能を追記する。スキルが授業用アプリを作るときは、この約束に従うよう `SKILL.md` に一文足す。

## 11. 最初の対応アプリ（`lessons/katei-kondate/app/kondate-keisan.html`）

本体の対応後に、10章の公開仕様だけを見て対応させる（本体側に献立アプリ専用の処理を入れていないことの確認を兼ねる）。

- `hello` で出力を宣言：`summary`（まとめの文章 `text`）、`target`（Ⓒ夕食の目標量 `text`）、`dinner`（夕食の献立 `text`）、`chart`（まとめタブの表とグラフ `image`）。
- 入力が変わるたびに（1〜2秒まとめて）送る。`writable: false` やリンクの無い出力は送らない。
- 第2段階が使えるときは `saveState` で途中状態を保存し、`ready.state` から復元する。使えないときは、今までどおりファイルの保存／開くとまとめのコピーを残す。
- デッキ（`lessons/katei-kondate/make-spec.py`）の README に、結びつけの例（例：`summary`→Ⓒの欄、`chart`→画像欄）を書く。必要ならアプリ用の欄（記述1・画像1）を持つページを足す。

## 12. 安全面の確認事項

- アップロードしたアプリは不透明な origin のまま（allow-same-origin を足さない）。親の DOM・セッションに触れられない。
- アプリにできるのは「結びつけられた欄に、本人の値を書く」「本人の保存済みの値と途中状態を読む」だけ。他の欄・他の生徒・他の作品には書けず、読めない。
- 先生の画面・プレビュー・サムネイル・ゲスト・読み取り専用・閉じたワークシートでは保存しない。
- 値の種類・長さ・画像の形式と容量・頻度・宣言の大きさを、親とサーバーの両方で制限する。
- 悪意のあるアプリ（偽の `key`、別の欄の `fieldId` を名乗る、大量送信、巨大な値）でも害が出ないことをテストで示す。

## 13. テスト

- 単体：`parseEmbedBinding`（新しいキーあり・なし・不正）、値の種類×欄の種類の検証（5章の全行）、メッセージ検証（source・origin・key・頻度・上限）、JSON の後方互換（古い作品・古い parser）、付け替え（コピー・複製・統合）。
- サーバー：Node（`tests/server`）と Cloudflare（`tests/cloudflare`）の両方で、回答の保存が本人・開いているワークシート・項目・値の検証を守ること。新しいキーを含む作品の保存と読み込み。第2段階を実装する場合は、途中状態の保存の権限・上限。
- E2E（Playwright）：見本アプリA・B と献立アプリで、配置 → 出力を回答欄に結びつけ → 生徒として操作 → 回答欄に保存 → 授業コンソールの回答一覧・集計に出る → 回答スライドの共有で他の生徒にも見える → ページを移って戻ると `ready` で値が戻る。先生の編集画面では保存されない。`hello` を送らない従来のアプリが今までどおり動く。
- 既存の `npm test`・`npm run test:cloudflare` などがすべて通ること。

## 14. 更新履歴・バージョン・デプロイ

- 新機能なので minor を上げる。作業開始時に全ブランチの最新版を確認し、最新を土台にする（2026-12-04 時点：最新 0.181.0 `claude/guest-settings-to-console-0.181.0`、main 0.180.1）。
- 第1段階と第2段階を別のリリースにする場合は、それぞれで更新履歴を追加する。
- `src/releaseHistory.ts` の先頭に利用者向けの日本語の説明（例：「埋め込んだアプリの結果を、生徒の回答欄に保存できるようになりました。アプリの出力ごとに保存先を選べます」）。`package.json`・`package-lock.json` を合わせる。
- AGENTS.md どおり、検証を終えたら Cloudflare 本番へデプロイし、公開後に実際の画面で確認する。失敗が残れば成功扱いにせず報告する。

## 15. 完了の条件

1. 先生がサイドバーで、アプリの出力ごとに保存先の回答欄を選べる（種類の合う欄だけが出る）。
2. 生徒がアプリを操作すると、結びつけた欄に自動で保存され、授業コンソール・集計・回答スライドの共有で他の人も見られる。
3. ページを移って戻ると、アプリが本人の保存済みの値を受け取れる（第2段階を含める場合は途中状態も）。
4. 先生の画面・ゲスト・読み取り専用・閉じたワークシートでは保存されない。他の欄・他人には書けない。
5. 本体に特定のアプリの知識が入っていない。見本アプリ2つと献立アプリが、公開仕様だけで動く。`hello` を送らない従来のアプリはそのまま動く。
6. 古い作品・古い版との互換が保たれ、Node と Cloudflare の両方でテストが通る。
7. 公開仕様 `docs/embed-apps.md`・橋渡しスクリプト・スキルの説明が更新されている。
8. 更新履歴・バージョンを更新し、本番に公開して確認した。
