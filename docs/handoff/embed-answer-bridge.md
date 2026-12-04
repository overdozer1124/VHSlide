# 制作指示書：埋め込みアプリの結果を回答欄へ保存する（アプリ→ワークシートの橋渡し）

作成：2026-12-04　依頼：ODNさん（方式③で進める決定）
対象：VHSlide 本体（フロント・Nodeサーバー・Cloudflare）と、授業用アプリ `lessons/katei-kondate/app/kondate-keisan.html`

## 1. 目的と背景

授業スライドに埋め込んだWebアプリ（例：1日の献立 食品群計算）に生徒が入力した結果を、**その生徒のワークシートの回答欄に保存**し、授業コンソールの回答一覧・設問ごとの集計・回答スライドの共有で**他の人も参照できる**ようにする。

現状（VHSlide 0.181.0 で確認）、これはできない。

- VHSlide と埋め込みアプリのやり取りは、サムネイル用の `vhslide-embed:request-snapshot` / `vhslide-embed:snapshot` の2種類だけ（`src/SlideEmbed.tsx`、`src/embedBridgeScript.ts`）。アプリの入力値を受け取る経路がない。
- 一覧・共有などの静止表示ではアプリは起動せず、プレースホルダーかサムネイル（`embed.poster`）を出すだけ（`src/Canvas.tsx` の `if (e.embed) return <SlideEmbed element={e} />`）。
- サムネイルは編集者が配置したときに、まだ無い場合だけ撮る（`Canvas.tsx` の `onPoster` は `editable && onChange` のときだけ）。生徒ごとの状態は残らない。
- アップロードしたアプリは `/api/pub/apps/<uuid>` から CSP `sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads`（allow-same-origin なし）で配信され、origin は不透明（`"null"`）。localStorage も使えないため、ページを移ると入力が消える。

## 2. ユーザー要件（変えないこと）

- 生徒の操作は増やさない。アプリで入力すれば、紐づけた回答欄に自動で保存される。
- 先生は、配置したアプリを**どの回答欄に保存するか**をサイドバーで選ぶだけ。選ばなければ今までどおり（何も保存しない）。
- 生徒は自分の回答しか読み書きできない。アプリは他人の回答を読めない。
- 授業コンソール・回答スライドの共有・学びの記録・CSV は、通常の回答と同じに扱う（特別な表示を作らない）。
- AGENTS.md の要件を守る：共有時の編集権限は画面だけでなく Node サーバーと Cloudflare の両方で維持する。JSON の後方互換性と既存クラウドデータの移行を確認する。更新履歴・バージョン・本番デプロイと公開後の確認まで行う。
- UI/UX の既存仕様（2次元ナビゲーション、フィルタ後の格子配置など）は変えない。

## 3. 仕様

### 3.1 作品JSON（埋め込み要素）

`EmbedBinding` に任意のキー `answer` を追加する。

```ts
export type EmbedBinding = {
  url: string;
  poster?: string;
  /** アプリの結果を保存する回答欄（この作品のワークシートの項目）。無ければ保存しない。 */
  answer?: { worksheetId: string; fieldId: string };
};
```

- `parseEmbedBinding` で `answer` を検証する（両方とも文字列・長さ上限・id の文字種は既存の worksheetId / field id と同じ規則）。不正なら `answer` だけ外して読み込む（作品全体を拒否しない）か、既存方針に合わせてエラーにするかは、他の任意キーの扱いに合わせる。
- 後方互換：古い作品は `answer` が無いだけ。古い版のアプリで新しい作品を開いても、現行の `parseEmbedBinding` は url と poster だけを取り出すので壊れない（要テスト）。
- `docs/deck.schema.json` に `answer` を追記する。
- 作品のコピー・ページの複製・JSONの追加（別作品への取り込み）・ワークシートの統合で、`worksheetId` / `fieldId` が付け替わる処理があるか確認し、`responseField` の付け替えと同じ扱いにする（付け替えられない場合は `answer` を外す）。

### 3.2 保存できる回答欄の種類

- `text`（記述）：アプリが送る**文字のまとめ**（2000字以内。既存の上限）。
- `drawing`（画像・手描き）：アプリが送る**画像**（表やグラフの画面）。値の形式は既存の `validateDrawingValue` が受け付ける形に合わせる（画像1枚として入れる。容量は既存の画像欄の上限に従う）。
- 他の種類（single/multiple/radar など）は v1 では対象外。サイドバーの選択肢にも出さない。

### 3.3 メッセージの約束（バージョン1）

アプリ → VHSlide（親）：

```js
parent.postMessage({ type: "vhslide-embed:answer", version: 1, text: "…" }, "*");          // text 欄に紐づくとき
parent.postMessage({ type: "vhslide-embed:answer", version: 1, image: "data:image/jpeg;base64,…" }, "*"); // drawing 欄
parent.postMessage({ type: "vhslide-embed:answer-request", version: 1 }, "*");              // 自分の保存済みの値を求める
```

VHSlide（親）→ アプリ：

```js
{ type: "vhslide-embed:answer-state", version: 1,
  linked: true,            // 回答欄が紐づいているか
  writable: true,          // いま保存できるか（生徒・ワークシートが開いている・読み取り専用でない）
  kind: "text" | "drawing",
  text?: "…",              // 本人の保存済みの文字（text 欄のとき）
  saved?: true }           // 直前の answer を保存できたときの確認
```

- 親は、アプリの読み込み完了時と `answer-request` を受けたときに `answer-state` を送る。保存できた後にも `saved: true` で知らせる。
- アップロードしたアプリ（origin が `"null"`）への送信は `"*"`、URL のアプリにはその origin を指定する（既存のスナップショットと同じ判定 `uploaded` を使う）。

### 3.4 受け取り側（`SlideEmbed.tsx`）の検証（必須）

1. `event.source === iframe.contentWindow` であること。origin は、アップロードしたアプリなら `"null"`、URL のアプリなら `new URL(url).origin` と一致すること（スナップショットと同じ）。
2. 要素に `embed.answer` があり、その回答欄が**いま開いている作品のワークシート**に実在し、種類が text / drawing であること。
3. 見ている人が回答者であること：`worksheets.enabled`、`binding.deckId === worksheets.deckId`、ワークシートの `status === "open"`、`!worksheets.readOnly`。先生（ホスト）の編集画面・プレビューでは保存しない（`writable: false` を返す）。
4. 値の検証：`text` は文字列・2000字以内（超えたら切らずに拒否してアプリに知らせる）。`image` は `data:image/(jpeg|png);base64,` で始まり、既存の画像欄の上限以内。
5. 保存の頻度：同じ要素からの送信は 1 秒程度まとめてから保存（最後の値を使う）。1分あたりの回数に上限を設ける。
6. 保存は**既存の経路**で行う：`useAnswers().change("worksheet", sheetId, { [fieldId]: value })`（必要なら `flush`）。手で入力したときと同じく、サーバー側の `parseWorksheetValues` が検証する。新しいAPIは作らない。
7. 保存したら、回答欄の近くかアプリの枠の端に小さく「アプリの結果を回答欄に保存しました」と出す（既存のトースト/保存表示があればそれを使う）。

### 3.5 サーバー（Node・Cloudflare）

- 保存は既存のワークシート回答の保存APIを使うため、**本人の回答だけを書ける・ワークシートが開いているときだけ書ける**という権限は既存のサーバー側の検証で守られているはず。`server/app.ts` と `cloudflare/directory.ts` の両方で、回答の保存が「本人・開いているワークシート・存在する項目・種類ごとの値の検証（`parseWorksheetValues`）」を通ることを、コードとテストで確認する。足りなければ両方に同じ検証を足す。
- 作品の保存（`parseDeck` 経由）で `embed.answer` が両サーバーで受け付けられることを確認する（共有の `src/model.ts` を使っているはずだが、Cloudflare 側の独自検証があれば合わせる）。
- 他人の回答をアプリに渡す経路を作らない（`answer-state` は本人の値だけ）。

### 3.6 編集画面（サイドバー）

`src/FormSidebarEditor.tsx` の埋め込みアプリの編集部分（「Sidebar editor for a slide-placed embedded app」）に、

- 「結果を保存する回答欄」：選択肢＝「保存しない」＋この作品のワークシートの text / drawing 項目（「ワークシート名：項目名（記述／画像）」）。
- 選んだら `embed.answer` を設定。回答欄を後で削除した場合は「回答欄が見つかりません」と表示し、保存はしない。
- 説明文：「アプリから結果が送られると、生徒の回答としてこの欄に保存されます。アプリ側の対応が必要です（橋渡しの説明）。」

### 3.7 橋渡しスクリプト

- `src/embedBridgeScript.ts`（アップロードしたアプリにはサーバーが配信時に自動で入れる。`withEmbedBridge`）に、アプリ作者向けの小さな関数を追加する：
  - `window.VHSlideEmbed.sendAnswer({ text })` / `sendAnswer({ image })`
  - `window.VHSlideEmbed.onAnswerState(callback)`（`answer-state` を受け取る）
  - `window.VHSlideEmbed.requestAnswer()`
- 外部URLのアプリ向けに公開している `https://vhslide-textmine.overdozer1124.workers.dev/v1/embed-bridge.js` がどこから配信されているかを確認し、同じ内容に更新する（別のワーカーなら、その更新手順も記録する）。
- 生の postMessage（3.3）でも動くこと。橋渡しスクリプトは便利関数にすぎない。
- アプリの「アプリを追加」画面の説明（`EmbedPanel.tsx` の `embed-bridge-help`）に、回答欄への保存の書き方を追記する。

## 4. 授業用アプリの対応（`lessons/katei-kondate/app/kondate-keisan.html`）

本体の対応後に行う。

- 入力が変わるたびに（1〜2秒まとめて）、`text` 欄向けに「まとめ」（既存の `summaryText()` の内容）を送る。
- `answer-state` に保存済みの `text` があれば、それをもとに入力を復元できるようにする。復元用に、まとめの末尾へ機械可読の行（例：`#data:` に続く短い JSON。2000字に収まる範囲）を付けるか、復元はファイル保存に任せるかを決める。2000字を超えそうなときは、まとめを優先し、復元用の行を省く。
- `drawing` 欄に紐づけた場合は、まとめタブの表とグラフの画面を画像にして送る（キャンバスに描くか、既存の DOM 撮影の仕組みを流用）。
- `linked: false` や `writable: false` のときは今までどおり（「まとめをコピー」「保存／開く」）。
- デッキ側：「夕食でとりたい量を計算しよう」付近の回答欄（例：Ⓒや夕食の献立）をアプリの保存先にする例を README に書く。必要なら、アプリ用の text 欄・drawing 欄を1つずつ持つページを `make-spec.py` に追加する。

## 5. 安全面の確認事項

- アップロードしたアプリは不透明な origin のまま（allow-same-origin を足さない）。親の DOM・セッションには触れられない。
- アプリは「紐づけた1つの回答欄に、本人の値を書く」以外はできない。読めるのは本人の保存済みの値だけ。
- 先生の画面・プレビュー・サムネイルでは保存しない。ゲスト・読み取り専用でも保存しない。
- 値の長さ・画像の形式と容量・頻度を、親とサーバーの両方で制限する。
- 悪意のあるアプリでも、他の欄・他の生徒・他の作品に書けないことをテストで示す。

## 6. テスト

- 単体：`parseEmbedBinding`（answer あり・なし・不正）、メッセージ検証（source・origin・種類・長さ・頻度・紐づけ先の不在）、JSON の後方互換（古い作品・古い parser）。
- サーバー：Node（`tests/server`）と Cloudflare（`tests/cloudflare`）の両方で、回答の保存が本人・開いているワークシート・項目・値の検証を守ること。`embed.answer` を含む作品の保存と読み込み。
- E2E（Playwright）：アップロードしたテスト用アプリを配置し、回答欄を紐づける → 生徒として開きアプリから送る → 回答欄に保存され、授業コンソールの回答一覧に出る → 回答スライドの共有で他の生徒にも見える → ページを移って戻ると `answer-state` で値が戻る。先生の編集画面では保存されないこと。
- 既存の `npm test`・`npm run test:cloudflare` などがすべて通ること。

## 7. 更新履歴・バージョン・デプロイ

- 新機能なので minor を上げる（作業開始時に全ブランチの最新版を確認すること。2026-12-04 時点の最新は 0.181.0（`claude/guest-settings-to-console-0.181.0`）、main は 0.180.1）。最新版を土台にする。
- `src/releaseHistory.ts` の先頭に、利用者向けの日本語の説明を追加（例：「埋め込んだアプリの結果を、生徒の回答欄に保存できるようになりました」）。`package.json` と `package-lock.json` を合わせる。
- `vhslide-lesson` スキルの `reference/vhslide-features.md` に新機能と使い方を追記する。
- AGENTS.md の運用方針どおり、検証を終えたら Cloudflare 本番へデプロイし、公開後に実際の画面で確認する。失敗が残れば成功扱いにせず報告する。

## 8. 完了の条件

1. 先生がサイドバーでアプリの保存先の回答欄を選べる。
2. 生徒がアプリで入力すると、その欄に自動で保存され、授業コンソール・回答スライドの共有で他の人も見られる。
3. ページを移って戻ると、アプリが本人の保存済みの値を受け取れる。
4. 先生の画面・ゲスト・読み取り専用・閉じたワークシートでは保存されない。他の欄・他人には書けない。
5. 古い作品・古い版との互換が保たれる。Node と Cloudflare の両方でテストが通る。
6. 更新履歴・バージョンを更新し、本番に公開して確認した。
7. 献立アプリが新しい仕組みで結果を送るように更新されている。
