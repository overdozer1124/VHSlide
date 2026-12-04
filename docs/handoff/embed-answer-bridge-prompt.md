# Muse への依頼文：埋め込みアプリの結果を回答欄へ保存する機能

以下を、そのまま作業セッションへの依頼として使う。

---

VHSlide の新機能の制作をお願いします（ODNさんの決定：方式③）。

1. GitHub の `overdozer1124/VHSlide` から、ブランチ `claude/happy-albattani-ewa1sc` の `docs/handoff/embed-answer-bridge.md`（制作指示書）を読んでください。ほかに `lessons/katei-kondate/app/kondate-keisan.html`（対象の授業用アプリ）と `lessons/katei-kondate/README.md` も読んでください。
2. 作業の土台は、全ブランチのうち `package.json` の version が最も新しい版にしてください（2026-12-04 時点では `claude/guest-settings-to-console-0.181.0` の 0.181.0。main は 0.180.1）。作業ブランチはそこから作ります。
3. 指示書の「2. ユーザー要件」と「5. 安全面の確認事項」は必ず守ってください。リポジトリの `AGENTS.md`（更新履歴・バージョン・Node と Cloudflare の両方での権限維持・後方互換・本番デプロイと公開後の確認）にも従ってください。
4. 進め方：
   - 最初に、指示書に書かれたファイル（`src/SlideEmbed.tsx`、`src/embedBinding.ts`、`src/embedBridgeScript.ts`、`src/FormSidebarEditor.tsx`、`src/AnswerStore.tsx`、`src/worksheets.ts`、`server/app.ts`、`cloudflare/directory.ts`）を読んでください。そのうえで、指示書の前提と実装が食い違う点があれば、作業前に一覧にして報告してください。前提が合っていれば、そのまま進めてかまいません。
   - 指示書の 3（本体）→ 6（テスト）→ 7（更新履歴・デプロイ）→ 4（授業用アプリの対応）の順に進めてください。
   - 外部URL向けの橋渡しスクリプト（`vhslide-textmine.overdozer1124.workers.dev/v1/embed-bridge.js`）の配信元が別のリポジトリやワーカーで、手が届かない場合は、その部分だけ保留にして報告してください。
5. 完了したら、次の項目を日本語で報告してください。
   - 変更点の要約
   - 新しいバージョン番号
   - テストの結果（Node・Cloudflare・E2E）
   - 本番への公開と確認の結果
   - 保留・残課題
   - 先生向けの使い方（サイドバーで保存先の回答欄を選ぶ手順）
   - アプリ作者向けの書き方（`postMessage` と `VHSlideEmbed` の例）

判断に迷う仕様の選択（例：不正な `answer` を外すか、作品全体をエラーにするか）は、既存の同種の処理に合わせてください。合わせた内容は報告に書いてください。
