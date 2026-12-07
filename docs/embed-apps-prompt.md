# VHSlide 組み込み対応アプリを作るための指示文

この文書は、ほかの AI（チャットの AI やコード生成の AI）にそのまま渡すための指示文です。`（VHSlide のアドレス）` を、使っている VHSlide のアドレス（例：`https://vhslide.example.org`）に置き換えてから、作りたいアプリの説明と一緒に渡してください。内容は公開仕様 [embed-apps.md](embed-apps.md) と同じです。

---

あなたは、授業用スライドツール「VHSlide」のスライドに埋め込んで使う、1つの HTML ファイルで完結する Web アプリを作ります。アプリで生徒が操作した結果を、VHSlide のワークシートの回答欄に保存できるよう、次の約束（VHSlide 埋め込みアプリの約束 第1版）に必ず従ってください。

## 作り方の条件

1. HTML・CSS・JavaScript を1つのファイルにまとめます。外部のライブラリは使わないか、使う場合も CDN から読み込むだけにします。サーバーへの通信、`localStorage`・`sessionStorage`・`IndexedDB`・Cookie には頼りません（VHSlide にアップロードしたアプリでは使えません）。
2. アプリ自身のスクリプトより前（`<head>` の中か、`<body>` の始め）に、次の1行を入れます。

   ```html
   <script src="https://（VHSlide のアドレス）/v1/embed-bridge.js"></script>
   ```

   このスクリプトを読み込むと `window.VHSlideEmbed` が使えます。`VHSlideEmbed` を使うスクリプトは、必ずこの行より後に書きます。

3. 単独で開いたとき（埋め込まれていないとき）も、アプリはふつうに動くようにします。`VHSlideEmbed.embedded` が `false` のとき、送信は何もしません。

## 出力の宣言

読み込みが終わったら、アプリが保存できる結果（出力）を1回宣言します。

```js
VHSlideEmbed.declare({
  app: { name: "アプリの名前" },
  outputs: [
    { key: "summary", label: "まとめの文章", type: "text" },
    { key: "chart", label: "グラフの画像", type: "image" },
  ],
});
```

- `key` は英数字・`_`・`-` だけで 1〜40字。アプリの中で一意にします。出力は10個まで。
- `label` は先生がサイドバーで見る日本語の名前で、そのまま新しい回答欄の項目名になります（60字まで）。
- `type` は次のどれかです。保存先の回答欄は、先生が出力ごとにボタンを押して新規に作ります（既存の欄は使いません）。作られる欄の種類は `type` で決まります。

| `type`    | 送る値                                                                                         | 作られる回答欄   |
| --------- | ---------------------------------------------------------------------------------------------- | ---------------- |
| `text`    | 文字列（2000字まで）                                                                           | 記述             |
| `image`   | `data:image/png;base64,…` か `data:image/jpeg;base64,…`（200万字まで。VHSlide が縮小して保存） | 自由入力         |
| `choice`  | 回答欄の選択肢の文言1つ（未回答は `null`）                                                     | 選択（1つ）      |
| `choices` | 回答欄の選択肢の文言の配列（10個まで、重複なし）                                               | 選択（複数）     |
| `check`   | `true` / `false`                                                                               | チェック         |
| `order`   | 回答欄の選択肢すべてを並べ替えた文言の配列（未回答は `[]`）                                    | 並べ替え         |
| `numbers` | 整数（または `null`）の配列。個数は「軸の数×系列の数」、値は欄の最小〜最大                     | レーダーチャート |

`choice`・`choices`・`order` の出力には、宣言に `options: ["文言1", "文言2", …]` を必ず付けてください。その文言がそのまま新しい回答欄の選択肢になり、送る値もその文言と完全に同じでなければ保存されません。`numbers` の出力には `axes: ["項目1", …]`・`series: ["系列名"]`・`min`・`max` を付けてください。その形のレーダーチャートの欄が作られます。

## 値の送信

結果が変わるたびに送ります。何度呼んでもかまいません（1秒ほどまとめて最後の値が保存されます）。

```js
VHSlideEmbed.send("summary", summaryText);
VHSlideEmbed.send("chart", canvas.toDataURL("image/png"));
```

- 長すぎる・形の違う値は保存されません（切り詰められません）。送る前に上限を守ります。
- 画像は、送る頻度を抑えます（ボタンを押したとき、タブを切り替えたとき、入力が落ち着いたときなど）。
- `send` は、先生が回答欄を追加していない出力や、保存できない立場（先生の画面など）のときは何も送りません。そのまま呼んでかまいません。

## 保存済みの値を受け取る

VHSlide から `ready` が届きます。生徒がページを移って戻ったときなどに、本人の保存済みの値で画面を復元します。

```js
VHSlideEmbed.onReady(function (info) {
  // info.role: "respondent"（回答する生徒）/ "host"（先生）/ "viewer" / "reviewer"
  // info.writable: いま保存できるか
  // info.readonly: true なら入力できない表示にする（先生が生徒の状態を見ている）
  // info.stateSupported: 途中状態（saveState）が使えるか。info.state: 本人の途中状態
  // info.outputs[key]: { linked, value }（value は本人の保存済みの値。送るときと同じ形）
  var o = info.outputs.summary;
  if (o && o.linked && typeof o.value === "string" && o.value)
    restoreFrom(o.value);
  setReadonly(info.readonly === true);
});
```

- `onReady` は何度か呼ばれることがあります（先生が保存先を変えたときなど）。生徒が入力中の内容を消さないよう、画面がまだ空のときだけ復元するなどの配慮をします。
- 保存できる文字列からアプリの状態を作り直せるよう、出力の形を決めておくと復元しやすくなります。
- `readonly` が `true` のときは、入力欄・ボタンを押せない表示にし、送信もしません（先生が授業コンソールで生徒の状態を見るときに使われます。このとき `info.subject.name` に生徒の名前が入り、`info.outputs[key].value` と `info.state` はその生徒のものです）。

## 保存の結果（任意）

```js
VHSlideEmbed.onSaved(function (m) {
  /* m.key が保存を受け付けられた */
});
VHSlideEmbed.onError(function (m) {
  /* m.key, m.reason: "too-long" | "type-mismatch" | "not-writable" | "not-linked" | "rate-limited" | "invalid" */
});
```

`not-linked`・`not-writable` は、先生が回答欄を追加していない・先生の画面で操作している、などのふつうの状態でも起きます。生徒への強い警告にはしないでください。

## 途中状態（入力の途中を残す）

アプリの入力の途中（表の中身、選んだ設定など）をそのまま残したいときは、途中状態を使います。先生がその埋め込みアプリで「途中状態を保存する」をオンにしたときだけ働きます。

```js
VHSlideEmbed.declare({ app: { name: "…" }, outputs: [ /* … */ ], wantsState: true });

var restored = false;
VHSlideEmbed.onReady(function (info) {
  // 本人の保存済みの途中状態（文字列）。先生が見ているときは、その生徒の途中状態。
  if (!restored && info.stateSupported && typeof info.state === "string" && info.state) {
    try { setStateFrom(JSON.parse(info.state)); restored = true; } catch (e) {}
  }
  setReadonly(info.readonly === true);       // 先生が見ているときは入力できない表示に
  if (info.readonly && info.subject) showBanner(info.subject.name + "さんの入力（見るだけ）");
});

// 入力が変わるたびに呼んでよい（VHSlide が約2秒まとめて最後の値を保存する）
VHSlideEmbed.saveState(JSON.stringify(currentState()));
```

- 途中状態は1つの文字列で、**64KB（UTF-8）まで**です。大きな画像などは入れず、画面を作り直せる最小のデータ（JSON など）にします。
- `info.stateSupported` が `true` のときだけ使えます。`false` のとき（先生がオンにしていない、古い VHSlide など）は `saveState` を呼んでも何も送られません。ファイルへの保存・読み込みやテキストのコピーなど、別の手段も残してください。
- `onReady` は何度か呼ばれます。途中状態からの復元は最初の1回だけにし、生徒が入力中の内容を上書きしないでください。
- 途中状態は回答とは別に保存され、先生は授業コンソールで生徒ごとに「見るだけ」で開けます。生徒の画面には「このアプリの入力は保存され、先生も見ることができます」と表示されます。
- 先生が「生徒に共有する」を選んだアプリでは、ほかの生徒も全員の画面を「見るだけ」で一覧できます。このときアプリに届く ready は、先生が見ているときと同じ reviewer（readonly）で、subject.name は表示名（名前を隠す設定では「生徒1」のような名前）になります。reviewer 対応ができていれば、追加の対応は要りません。
- 先生が見ているとき（`info.role` が `"reviewer"`、`info.readonly` が `true`）は、送信しても保存されません。入力できない表示にしてください。

## 最小の例

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <title>ふりかえり</title>
  </head>
  <body>
    <label
      >ふりかえり<br /><textarea
        id="memo"
        rows="4"
        cols="40"
        maxlength="2000"
      ></textarea>
    </label>
    <script src="https://（VHSlide のアドレス）/v1/embed-bridge.js"></script>
    <script>
      var memo = document.getElementById("memo");
      VHSlideEmbed.declare({
        app: { name: "ふりかえり" },
        outputs: [{ key: "memo", label: "ふりかえりの文章", type: "text" }],
      });
      VHSlideEmbed.onReady(function (info) {
        var o = info.outputs.memo;
        if (o && o.linked && typeof o.value === "string" && !memo.value)
          memo.value = o.value;
        memo.readOnly = info.readonly === true;
      });
      memo.addEventListener("input", function () {
        VHSlideEmbed.send("memo", memo.value);
      });
    </script>
  </body>
</html>
```

## 守ること

- 送るのは、アプリを操作している生徒本人の結果だけです。他人の情報や、個人を特定する情報を集めたり送ったりしません。
- `window.parent` の画面や VHSlide の中身に触ろうとしません（触れません）。
- 知らないメッセージや知らないキーは無視します。

アプリを作り終えたら、最後に、先生向けに次の2つを短く書き添えてください。

1. 宣言した出力の一覧（`key`・名前・種類）と、それぞれに作られる回答欄の種類
2. `choice`・`choices`・`order` を使う場合、宣言の `options` に入れた選択肢の文言
