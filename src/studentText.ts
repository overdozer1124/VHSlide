import type { DisplayMode } from "./displayMode.ts";

/**
 * Wording table of the students' screens (0.207.0, easy display mode;
 * 0.208.0 adds the keys found by scripts/scan-student-text.mjs).
 *
 * - Keys are named by meaning (`area.what`).
 * - `normal` is the wording used so far, character for character. Never
 *   rephrase it here: changing `normal` changes the current screens.
 * - `easy` is the wording for younger pupils (design memo §6: up to the
 *   3rd-grade kanji, office words replaced, same meaning as `normal`).
 *   A key without `easy` shows `normal` in the easy mode as well.
 * - `{name}` marks a value filled in by the screen; both wordings must use
 *   the same set of names.
 * - Teacher-only screens (lesson console, editors, host panels) stay out
 *   of this table.
 */
export type StudentTextEntry = {
  readonly normal: string;
  readonly easy?: string;
};

export const STUDENT_TEXT = {
  // ── 参加・作品一覧（CloudPanel の生徒側部分） ──
  "cloud.title": { normal: "クラウドの作品", easy: "ほぞんした さくひん" },
  "cloud.subtitle": {
    normal: "作品を開く・共有する・編集できる範囲を決める",
    easy: "さくひんを ひらく・みんなで つかう・なおせる ところを きめる",
  },
  "cloud.googleLoadError": {
    normal:
      "Googleのサインインを読み込めませんでした。接続を確認して開き直してください。",
    easy: "Googleの サインインが ひらけませんでした。インターネットに つながっているか たしかめて、もう一回 ひらいて ください。",
  },
  "cloud.busy": { normal: "処理しています…", easy: "すすめています…" },
  "join.title": { normal: "参加申請", easy: "さんかの おねがい" },
  "join.subtitle": {
    normal: "ホストの承認後に作品へ参加できます",
    easy: "せんせいが いいよと いうと、さくひんに 入れます",
  },
  "join.pendingTitle": {
    normal: "ホストの承認を待っています",
    easy: "せんせいが いいよと いうのを まっています",
  },
  "join.rejectedTitle": {
    normal: "参加は承認されませんでした",
    easy: "さんかは できませんでした",
  },
  "join.expiredTitle": {
    normal: "参加申請は失効しました",
    easy: "さんかの おねがいは もう つかえません",
  },
  "join.pendingBody": {
    normal:
      "参加を申請しました。承認されると作品が開きます。この画面を閉じている間は自動で切り替わりません。",
    easy: "さんかを おねがいしました。せんせいが いいよと いうと、さくひんが ひらきます。この 画面を とじている あいだは、ひとりでには ひらきません。",
  },
  "join.closedBody": {
    normal:
      "ホストに確認し、必要な場合は新しい招待リンクを受け取ってください。",
    easy: "せんせいに きいて ください。ひつような ときは、新しい リンクを もらって ください。",
  },
  "join.check": { normal: "承認状況を確認", easy: "いいよと いわれたか 見る" },
  "cloud.currentWork": {
    normal: "開いている作品",
    easy: "ひらいている さくひん",
  },
  "cloud.roleJoined": { normal: "参加中", easy: "さんかしています" },
  "cloud.tabLibrary": { normal: "作品一覧", easy: "さくひんの いちらん" },
  "cloud.tabSharing": { normal: "共有管理", easy: "みんなで つかう せってい" },
  "cloud.welcomeTitle": {
    normal: "作品を保存して、みんなでつくろう",
    easy: "さくひんを ほぞんして、みんなで つくろう",
  },
  "cloud.welcomeBody": {
    normal:
      "Googleアカウントでサインインすると、作品の保存や共同編集ができます。",
    easy: "Googleアカウントで サインインすると、さくひんを ほぞんしたり、みんなで いっしょに つくったり できます。",
  },
  "cloud.accountLegend": {
    normal: "使用するアカウント",
    easy: "つかう アカウント",
  },
  "cloud.accountGeneral": {
    normal: "一般のGoogleアカウント",
    easy: "ふつうの Googleアカウント",
  },
  "cloud.accountSchool": {
    normal: "加賀市の学校アカウント",
    easy: "加賀市の 学校の アカウント",
  },
  "cloud.preparing": {
    normal:
      "クラウド機能は準備中です。端末での編集とJSON保存はそのまま使えます。",
    easy: "インターネットに ほぞんする しくみは じゅんび中です。このタブレットで つくることと、ファイルへの ほぞんは できます。",
  },
  "cloud.libraryTitle": {
    normal: "保存した作品・参加した作品",
    easy: "ほぞんした さくひん・さんかした さくひん",
  },
  "cloud.libraryHint": {
    normal: "作品カードの「開く」から編集を始められます。",
    easy: "さくひんの「ひらく」を おすと、つくりはじめられます。",
  },
  "cloud.restrictedCopy": {
    normal: "ホストが担当ページのみの表示に設定しています。",
    easy: "せんせいが、じぶんの ページだけ 見えるように しています。",
  },
  "cloud.copyWork": {
    normal: "この作品のコピーを作る",
    easy: "この さくひんの コピーを つくる",
  },
  "cloud.saveWork": {
    normal: "この作品をクラウドに保存",
    easy: "この さくひんを ほぞんする",
  },
  "cloud.searchPlaceholder": {
    normal: "作品名で検索",
    easy: "さくひんの 名前で さがす",
  },
  "cloud.filterAll": { normal: "すべての作品", easy: "すべての さくひん" },
  "cloud.ownWorks": { normal: "自分の作品", easy: "じぶんの さくひん" },
  "cloud.joinedWorks": {
    normal: "参加している作品",
    easy: "さんかしている さくひん",
  },
  "cloud.refresh": { normal: "作品一覧を更新", easy: "いちらんを 新しくする" },
  "cloud.reopenConfirm": {
    normal:
      "未反映の変更は置き換わります。必要なJSONを保存してから、クラウドの内容を開き直してください。",
    easy: "まだ ほぞんされていない ところは きえます。ひつようなら ファイルに ほぞんしてから、ひらきなおして ください。",
  },
  "cloud.restoring": {
    normal: "復元途中（削除してやり直せます）",
    easy: "もとに もどしている とちゅう（けして やりなおせます）",
  },
  "cloud.opened": { normal: "開いています", easy: "ひらいています" },
  "cloud.updated": { normal: "更新：", easy: "さいごに かえた 日：" },
  "cloud.open": { normal: "開く", easy: "ひらく" },
  "cloud.deleteTitle": { normal: "作品を削除", easy: "さくひんを けす" },
  "cloud.trashConfirm": {
    normal:
      "「{title}」をごみ箱へ移動します。共同編集者も開けなくなります。クラウドの作品一覧にあるごみ箱から戻せます。",
    easy: "「{title}」を ごみばこに 入れます。いっしょに つくっている 人も ひらけなく なります。さくひんの いちらんの ごみばこから もどせます。",
  },
  "cloud.deleteDraftConfirm": {
    normal: "未完成の作品「{title}」を削除します。元の作品は変更しません。",
    easy: "まだ できていない さくひん「{title}」を けします。もとの さくひんは かわりません。",
  },
  "cloud.noMatch": {
    normal: "一致する作品がありません",
    easy: "あう さくひんが ありません",
  },
  "cloud.empty": {
    normal: "まだ作品がありません",
    easy: "まだ さくひんが ありません",
  },
  "cloud.noMatchHint": {
    normal: "検索条件を変えてみてください。",
    easy: "さがす ことばを かえて みてください。",
  },
  "cloud.emptyHint": {
    normal: "今つくっている作品をクラウドに保存すると、ここに並びます。",
    easy: "いま つくっている さくひんを ほぞんすると、ここに ならびます。",
  },
  "cloud.openFirst": {
    normal: "まず作品を開いてください",
    easy: "まず さくひんを ひらいて ください",
  },
  "cloud.openFirstHint": {
    normal: "クラウドに保存した作品を開くと、共有相手や権限を設定できます。",
    easy: "ほぞんした さくひんを ひらくと、だれと つかうか、なにが できるかを きめられます。",
  },
  "cloud.showLibrary": {
    normal: "作品一覧を見る",
    easy: "さくひんの いちらんを 見る",
  },
  "cloud.sharedTitle": {
    normal: "共有された作品です",
    easy: "みんなで つかう さくひんです",
  },
  "cloud.accessNone": {
    normal: "現在は閲覧のみです。編集の権限はホストが設定します。",
    easy: "いまは 見るだけです。かきかえられるかは せんせいが きめます。",
  },
  "cloud.accessScoped": {
    normal: "ホストが指定した範囲を編集できます。",
    easy: "せんせいが きめた ところを なおせます。",
  },
  "cloud.accessAll": {
    normal: "すべてのスライドを編集できます。",
    easy: "すべての スライドを なおせます。",
  },
  "cloud.sharedNote": {
    normal: "共有相手の追加や権限変更はホストが行います。",
    easy: "つかう 人を ふやしたり、できる ことを かえたり するのは せんせいです。",
  },
  "cloud.usageTitle": {
    normal: "あなたの写真の保存容量",
    easy: "あなたが しゃしんを ほぞんできる りょう",
  },
  "cloud.usageWarn": {
    normal:
      "上限に近づいています。不要な写真を整理するか、作品をJSONで保存してください。",
    easy: "もうすぐ いっぱいです。いらない しゃしんを けすか、さくひんを ファイルに ほぞんして ください。",
  },
  "cloud.usageFull": {
    normal:
      "上限に達しています。新しい写真は保存できません。写真を整理するか、作品をJSONで保存してください。",
    easy: "いっぱいです。新しい しゃしんは ほぞんできません。しゃしんを けすか、さくひんを ファイルに ほぞんして ください。",
  },
  "cloud.usageSame": {
    normal: "同じ写真は1回だけ数えます",
    easy: "同じ しゃしんは 1回だけ かぞえます",
  },
  "cloud.noticeSummary": {
    normal: "保存容量とご利用について",
    easy: "ほぞんできる りょうと つかいかた",
  },
  "cloud.backToLocal": {
    normal: "端末の作品へ戻る",
    easy: "このタブレットの さくひんへ もどる",
  },
  "cloud.jsonHint": {
    normal: "JSONで端末にも保存できます",
    easy: "ファイルにして このタブレットにも ほぞんできます",
  },
  // ── フォーム入口（ActivitiesPanel の生徒側） ──
  "forms.title": { normal: "ユーザーフォーム", easy: "とりくむ もの" },
  "forms.studentGuide": {
    normal: "今のスライドで取り組むものと、みんなの回答を見る入口です。",
    easy: "いまの スライドで とりくむ ものと、みんなの こたえを 見る ところです。",
  },
  "forms.groupWork": { normal: "取り組む", easy: "とりくむ" },
  "forms.groupGallery": { normal: "みんなの回答", easy: "みんなの こたえ" },
  "forms.survey": { normal: "アンケート" },
  "forms.worksheet": { normal: "ワークシート" },
  "forms.surveyNote": {
    normal: "集計では名前は出ません",
    easy: "みんなの こたえには 名前は 出ません",
  },
  "forms.surveyPurpose": {
    normal: "先生のアンケートに答える場所です。集計では名前は出ません。",
    easy: "先生の アンケートに こたえる ところです。みんなの こたえには 名前は 出ません。",
  },
  "forms.worksheetPurpose": {
    normal: "先生のワークシートに答える場所です。自分の回答の確認もできます。",
    easy: "先生の ワークシートに こたえる ところです。じぶんの こたえも 見られます。",
  },
  "forms.galleryPurpose": {
    normal: "先生が共有した、みんなの回答スライドを見る場所です。",
    easy: "先生が 見せている、みんなの こたえの スライドを 見る ところです。",
  },
  // ── 共通：受付の状態・保存の状態 ──
  "status.open": { normal: "受付中", easy: "うけつけ中" },
  "status.closed": { normal: "受付終了", easy: "おわり" },
  "status.notStarted": {
    normal: "まだ始まっていません",
    easy: "まだ はじまっていません",
  },
  "save.saving": { normal: "保存中…", easy: "ほぞん中…" },
  "save.unsaved": {
    normal: "未保存：{error}",
    easy: "まだ ほぞんされていません：{error}",
  },
  // ── ワークシート回答（SlideWorksheet） ──
  "ws.deletedOption": {
    normal: "（削除された選択肢）",
    easy: "（けされた せんたくし）",
  },
  "ws.unanswered": { normal: "（未回答）", easy: "（まだ こたえていません）" },
  "ws.orderHint": {
    normal: "下の項目を、順番に選んでください",
    easy: "下の ものを、じゅんばんに えらんで ください",
  },
  "ws.orderUndo": { normal: "タップで取り消し", easy: "タップで とりけす" },
  "answer.clearChoice": {
    normal: "選択を取り消す",
    easy: "えらんだのを やめる",
  },
  "ws.reason": { normal: "理由・考え", easy: "わけ・かんがえ" },
  "ws.reasonPlaceholder": {
    normal: "選んだ理由や考えを入力",
    easy: "えらんだ わけや かんがえを 書こう",
  },
  "ws.checkedCount": { normal: "チェックした数：", easy: "チェックした 数：" },
  "answer.autosavePending": {
    normal: "入力を自動保存します…",
    easy: "書いた ことを ほぞんします…",
  },
  "ws.saved": { normal: "入力は保存済みです。", easy: "ほぞんしました。" },
  "answer.autosaveHint": {
    normal: "入力すると自動保存します。",
    easy: "書くと、じどうで ほぞんします。",
  },
  "answer.openNote": {
    normal: " 受付が終わるまでは直せます。",
    easy: " しめきるまでは なおせます。",
  },
  "answer.draftNote": {
    normal: " 先生が受付を始めると入力できます。",
    easy: " 先生が はじめると 書けます。",
  },
  "answer.closedNote": {
    normal: " 受付は終了しました。",
    easy: " もう しめきりました。",
  },
  "ws.cannotInput": {
    normal:
      "この開き方では入力できません。クラウドの共有作品から開くと、受付中に入力できます。",
    easy: "この ひらきかたでは 書けません。みんなで つかう さくひんから ひらくと、うけつけ中に 書けます。",
  },
  "ws.previewOwn": {
    normal: "プレビュー · 自分の入力内容を表示しています。",
    easy: "見本 · じぶんが 書いた ことを 見せています。",
  },
  "ws.previewEmpty": {
    normal: "プレビュー · 個人の入力内容は含みません。",
    easy: "見本 · 書いた ことは 入っていません。",
  },
  // ── 担当ページの状態（AssignmentStatus） ──
  "assign.pending": {
    normal: "担当ページの準備待ち：{pages}。ページは自動作成されません。",
    easy: "じぶんの ページの じゅんびを まっています：{pages}。ページは じどうでは できません。",
  },
  "assign.missing": {
    normal: "削除済みの担当範囲があります。編集権限を確認してください。",
    easy: "けされた じぶんの ばしょが あります。なおせる ところを たしかめて ください。",
  },
  // ── ページの追加（guestPages） ──
  "pages.addNotAllowed": {
    normal: "ホストがページの追加を許可していません。",
    easy: "せんせいが、ページを ふやせないように しています。",
  },
  "pages.gridLimit": {
    normal: "縦・横は100マスまでです。",
    easy: "たて・よこは 100こまでです。",
  },
  "pages.pageLimit": {
    normal: "ページは{max}枚までです。",
    easy: "ページは {max}まいまでです。",
  },
  "pages.appendOnly": {
    normal: "ホストの設定により、担当行の末尾にのみ追加できます。",
    easy: "せんせいの きまりで、じぶんの 行の いちばん さいごにだけ ふやせます。",
  },
  // ── フォームのボタン・回答欄（ResponseFieldLauncher / ResponseField） ──
  "forms.button": { normal: "フォーム", easy: "とりくむ もの" },
  "forms.buttonTitle": {
    normal:
      "フォーム：ワークシート・アンケート・ウェブマップ・思考ツール・回答欄の追加・前の回答・生徒の編集用・アプリ",
    easy: "とりくむ もの：ワークシートや アンケートなどを ひらきます",
  },
  "field.placeholder": { normal: "ここに入力", easy: "ここに 書こう" },
  // ── 前の回答（SlidePrevAnswer） ──
  "prev.tag": { normal: "前の自分の回答", easy: "まえの じぶんの こたえ" },
  "common.loading": { normal: "読み込んでいます…", easy: "よみこんでいます…" },
  "prev.none": {
    normal: "まだ回答がありません。",
    easy: "まだ こたえが ありません。",
  },
  "prev.reason": { normal: "理由：{reason}", easy: "わけ：{reason}" },
  "prev.empty": { normal: "（未入力）", easy: "（まだ 書いていません）" },
  "prev.groupDefault": { normal: "班", easy: "はん" },
  "prev.groupAnswer": { normal: "{group}の回答", easy: "{group}の こたえ" },
  "prev.currentGroup": { normal: "（今の班）", easy: "（いまの はん）" },
  "prev.drawing": {
    normal: "（描いた絵は「学びの記録」で見られます）",
    easy: "（かいた 絵は「学びの きろく」で 見られます）",
  },
  "prev.checked": { normal: "チェック済み", easy: "チェックしました" },
  // ── アンケート回答（SurveyAnswerForm / SlideSurvey） ──
  "survey.saved": {
    normal: "回答は保存済みです。",
    easy: "こたえを ほぞんしました。",
  },
  "survey.heading": { normal: "アンケート ·" },
  "survey.kindText": { normal: "記述式", easy: "ことばで こたえる" },
  "survey.kindMultiple": { normal: "複数選択", easy: "いくつでも えらぶ" },
  "survey.kindSingle": { normal: "1つ選ぶ", easy: "1つ えらぶ" },
  "survey.placeholder": {
    normal: "ここに回答を入力",
    easy: "ここに こたえを 書こう",
  },
  "survey.otherWork": {
    normal: "回答は元のクラウド作品で受け付けます。",
    easy: "こたえは もとの さくひんで うけつけます。",
  },
  "common.unavailable": {
    normal: "未公開・削除済み、または接続を確認中です。",
    easy: "まだ 出ていないか、けされたか、つながるのを まっています。",
  },
  "survey.openShared": {
    normal: "共有作品の編集・発表画面から回答できます。",
    easy: "みんなで つかう さくひんを ひらくと こたえられます。",
  },
  // ── 追従・発表（HostFollowView） ──
  "follow.actionFailed": {
    normal: "操作できませんでした。",
    easy: "うまく できませんでした。",
  },
  "follow.pinned": {
    normal: "スライドを固定表示中",
    easy: "スライドを とめて 見せています",
  },
  "follow.youPresenting": {
    normal: "あなたが発表中です",
    easy: "あなたが はっぴょうしています",
  },
  "follow.presenterNow": {
    normal: "{name}さんが発表中",
    easy: "{name}さんが はっぴょうしています",
  },
  "follow.hostScreen": {
    normal: "{name}さんの画面を表示中",
    easy: "{name}さんの 画面を 見ています",
  },
  "follow.presenterHint": {
    normal:
      "ページの移動ができます。終わったら「発表を終える」を押してください。",
    easy: "ページを うごかせます。おわったら「はっぴょうを おわる」を おして ください。",
  },
  "follow.lockedHint": {
    normal: "ページ移動とスライド編集はできません。フォームの回答はできます。",
    easy: "ページを うごかしたり、スライドを なおしたりは できません。とりくむ ものには こたえられます。",
  },
  "follow.pinnedNotice": {
    normal: "先生がこのスライドを固定しています。",
    easy: "先生が この スライドを とめています。",
  },
  "follow.youPresentingNotice": {
    normal: "あなたが発表しています。移動したページが全員に表示されます。",
    easy: "あなたが はっぴょうしています。うごかした ページが みんなの 画面に 出ます。",
  },
  "follow.presenterNotice": {
    normal: "{name}さんが発表しています。",
    easy: "{name}さんが はっぴょうしています。",
  },
  "follow.gatherNotice": {
    normal: "ホストが集合をかけました。入力中だった内容は保存されています。",
    easy: "先生が みんなを あつめました。書いていた ことは ほぞんされています。",
  },
  "follow.prevPage": { normal: "前のページ", easy: "まえの ページ" },
  "follow.nextPage": { normal: "次のページ", easy: "つぎの ページ" },
  "follow.mapHint": {
    normal: "マップのページを選ぶと、そのページを全員に表示します",
    easy: "マップの ページを えらぶと、その ページが みんなの 画面に 出ます",
  },
  "follow.keyHint": {
    normal: "←・→キーでもページを移動できます",
    easy: "←・→キーでも ページを うごかせます",
  },
  "follow.notesClose": { normal: "ノートを閉じる", easy: "ノートを とじる" },
  "follow.notesOpen": { normal: "ノートを見る" },
  "follow.endPresent": { normal: "発表を終える", easy: "はっぴょうを おわる" },
  "follow.requesting": {
    normal: "発表を申請中です（先生の承認待ち）。",
    easy: "はっぴょうを おねがいしています（先生の へんじを まっています）。",
  },
  "follow.cancelRequest": {
    normal: "申請を取り消す",
    easy: "おねがいを やめる",
  },
  "follow.canPresent": {
    normal: "自分の端末から発表できます。",
    easy: "じぶんの タブレットから はっぴょうできます。",
  },
  "follow.request": {
    normal: "発表する（先生に許可をもらう）",
    easy: "はっぴょうする（先生に いいよと いってもらう）",
  },
  "follow.speakerNotes": {
    normal: "スピーカーノート",
    easy: "はっぴょうの ノート",
  },
  "follow.noNotes": {
    normal: "このページにノートはありません。",
    easy: "この ページに ノートは ありません。",
  },
  "follow.switching": {
    normal: "ホストの画面へ切り替えます…",
    easy: "先生の 画面に かわります…",
  },
  "follow.loadingHostPage": {
    normal: "ホストのページを読み込んでいます…",
    easy: "先生の ページを よみこんでいます…",
  },
  "follow.loadingMap": {
    normal: "マップを読み込んでいます…",
    easy: "マップを よみこんでいます…",
  },
  "follow.noChart": {
    normal: "見せているチャートはありません。",
    easy: "いま 見せている チャートは ありません。",
  },
  "follow.loadingChart": {
    normal: "チャートを読み込んでいます…",
    easy: "チャートを よみこんでいます…",
  },
  "follow.chartClass": {
    normal: "みんなのチャートを全員で見ています",
    easy: "みんなの チャートを みんなで 見ています",
  },
  "follow.chartOf": {
    normal: "{label}のチャートを全員で見ています",
    easy: "{label}の チャートを みんなで 見ています",
  },
  "follow.chartOfPerson": {
    normal: "{label}さんのチャートを全員で見ています",
    easy: "{label}さんの チャートを みんなで 見ています",
  },
  "follow.chartMine": {
    normal: "あなたのチャートです",
    easy: "あなたの チャートです",
  },
  "follow.topic": { normal: "話題 {n}", easy: "わだい {n}" },
  "follow.showPage": {
    normal: "このページを全員に表示",
    easy: "この ページを みんなに 見せる",
  },
  "follow.noSlide": {
    normal: "見せているスライドはありません。",
    easy: "いま 見せている スライドは ありません。",
  },
  "follow.loadingSlide": {
    normal: "スライドを読み込んでいます…",
    easy: "スライドを よみこんでいます…",
  },
  "common.slideOf": {
    normal: "{name}さんのスライド",
    easy: "{name}さんの スライド",
  },
  // ── みんなの回答ギャラリー（ResponseGalleryView） ──
  "gallery.title": {
    normal: "共有された回答スライド",
    easy: "みんなの こたえの スライド",
  },
  "gallery.viewOnly": { normal: "・閲覧のみ", easy: "・見るだけ" },
  "gallery.backToList": { normal: "回答一覧へ", easy: "こたえの いちらんへ" },
  "gallery.backToWork": { normal: "作品に戻る", easy: "さくひんに もどる" },
  "gallery.wordSlide": { normal: "スライド" },
  "gallery.wordStudent": { normal: "生徒", easy: "ともだち" },
  "gallery.pickSlide": { normal: "スライドを選択", easy: "スライドを えらぶ" },
  "gallery.untitled": { normal: "無題", easy: "だいめい なし" },
  "gallery.bySlide": { normal: "スライドごと" },
  "gallery.byAuthor": { normal: "作成者ごと", easy: "つくった 人ごと" },
  "gallery.none": {
    normal: "共有されている回答スライドはありません。",
    easy: "見せている こたえの スライドは ありません。",
  },
  "gallery.studentSlide": {
    normal: "生徒のスライド",
    easy: "ともだちの スライド",
  },
  "gallery.answerCount": { normal: "{n}人の回答", easy: "{n}人の こたえ" },
  "gallery.shareCount": {
    normal: " · 生徒のスライド{n}枚",
    easy: " · ともだちの スライド {n}まい",
  },
  "gallery.noneYet": {
    normal: "共有された回答はまだありません。",
    easy: "見せている こたえは まだ ありません。",
  },
  "gallery.studentMade": {
    normal: "生徒が作ったスライド",
    easy: "ともだちが つくった スライド",
  },
  "gallery.studentN": { normal: "生徒 {n}", easy: "ともだち {n}" },
  // ── 描画回答（WorksheetDrawing） ──
  "draw.shrinkFailed": {
    normal: "画像を保存できる大きさに縮小できませんでした。",
    easy: "がぞうを ほぞんできる 大きさに 小さく できませんでした。",
  },
  "draw.fileType": {
    normal: "PNG・JPEG・WebP・GIFの10MB以下の画像を選んでください。",
    easy: "PNG・JPEG・WebP・GIFで、10MBまでの がぞうを えらんで ください。",
  },
  "draw.imageLimit": {
    normal: "画像は{max}枚までです。",
    easy: "がぞうは {max}まいまでです。",
  },
  "draw.loadingFile": {
    normal: "「{name}」を読み込み中…",
    easy: "「{name}」を よみこんでいます…",
  },
  "draw.loadFailed": {
    normal: "画像を読み込めませんでした。",
    easy: "がぞうを よみこめませんでした。",
  },
  "draw.objectLimit": {
    normal: "画像と文字は合わせて{max}個までです。",
    easy: "がぞうと 文字は あわせて {max}こまでです。",
  },
  "draw.placeholderFree": {
    normal: "手描き・文字の回答欄",
    easy: "手で かく・文字で こたえる ところ",
  },
  "draw.placeholderImage": {
    normal: "画像・手描きの回答欄",
    easy: "がぞう・手で かいて こたえる ところ",
  },
  "draw.clickFree": {
    normal: "クリックして手描き・文字・画像で入力",
    easy: "おして、手で かいたり、文字や がぞうを 入れたり しよう",
  },
  "draw.clickImage": {
    normal: "クリックして画像を貼り付け・手描き",
    easy: "おして、がぞうを はったり、手で かいたり しよう",
  },
  "draw.cropHint": {
    normal: "枠をドラッグして切り抜く範囲を選んでください",
    easy: "わくを うごかして、きりとる ところを えらんで ください",
  },
  "draw.cropCancel": { normal: "切り抜きをやめる", easy: "きりとりを やめる" },
  "draw.cropDo": { normal: "切り抜く", easy: "きりとる" },
  "draw.crop": { normal: "切り抜き", easy: "きりとり" },
  "draw.tool": { normal: "ツール：", easy: "どうぐ：" },
  "draw.move": { normal: "動かす", easy: "うごかす" },
  "draw.moveImage": { normal: "画像を動かす", easy: "がぞうを うごかす" },
  "draw.pen": { normal: "ペン" },
  "draw.eraser": { normal: "消しゴム", easy: "けしゴム" },
  "draw.done": { normal: "完了", easy: "できた" },
  "draw.addText": { normal: "文字を追加", easy: "文字を 入れる" },
  "draw.addImage": { normal: "画像を追加", easy: "がぞうを 入れる" },
  "draw.undo": { normal: "戻す", easy: "もどす" },
  "draw.editText": { normal: "文字を編集", easy: "文字を なおす" },
  "draw.textBigger": { normal: "文字を大きく", easy: "文字を 大きく" },
  "draw.textSmaller": { normal: "文字を小さく", easy: "文字を 小さく" },
  "draw.deleteText": {
    normal: "選んだ文字を削除",
    easy: "えらんだ 文字を けす",
  },
  "draw.deleteImage": {
    normal: "選んだ画像を削除",
    easy: "えらんだ がぞうを けす",
  },
  "draw.front": { normal: "前面へ", easy: "前へ" },
  "draw.back": { normal: "背面へ", easy: "うしろへ" },
  "draw.clear": { normal: "消去", easy: "ぜんぶ けす" },
  // ── 思考ツール（SlideThinking の生徒側） ──
  "thinking.heading": {
    normal: "思考ツール · {title}",
    easy: "かんがえる どうぐ · {title}",
  },
  "thinking.closed": {
    normal: "書き込みの受付は終了しました",
    easy: "書きこみは おわりました",
  },
  "thinking.notStarted": {
    normal: "先生が受付を始めると書き込めます",
    easy: "先生が はじめると 書きこめます",
  },
  "thinking.ownNote": {
    normal:
      "ここには自分の分だけが出ます。みんなの分は先生が共有したときに見られます",
    easy: "ここには じぶんの ものだけが 出ます。みんなの ものは 先生が 見せた ときに 見られます",
  },
  "thinking.newerVersion": {
    normal: "このツールは、新しい版のVHSlideで開いてください。",
    easy: "この どうぐは、新しい VHSlideで ひらいて ください。",
  },
  "thinking.openShared": {
    normal: "共有作品の編集・発表画面で書き込めます。",
    easy: "みんなで つかう さくひんを ひらくと 書きこめます。",
  },
  "thinking.otherWork": {
    normal: "書き込みは元のクラウド作品で受け付けます。",
    easy: "書きこみは もとの さくひんで うけつけます。",
  },
  "thinking.joinGroup": {
    normal: "この思考ツールは班ごとに書き込みます。班に入ってください。",
    easy: "この どうぐは はんごとに 書きこみます。はんに 入って ください。",
  },
  "thinking.joinGroupButton": { normal: "{name}に入る", easy: "{name}に 入る" },
  "thinking.teacherScenes": {
    normal: "先生が場面を切り替えます",
    easy: "先生が 場面を かえます",
  },
  "thinking.lockedBy": {
    normal: "{name}さんが編集中です",
    easy: "{name}さんが なおしています",
  },
  "thinking.lockedByDot": {
    normal: "{name}さんが編集中です。",
    easy: "{name}さんが なおしています。",
  },
  "thinking.lockedByShort": {
    normal: "{name}さんが編集中",
    easy: "{name}さんが なおし中",
  },
  "thinking.someone": { normal: "他の参加者", easy: "ほかの 人" },
  "thinking.reason": { normal: "理由", easy: "わけ" },
  "thinking.reasonPlaceholder": {
    normal: "そう考えた理由を書こう",
    easy: "そう 考えた わけを 書こう",
  },
  "thinking.clearScenePoint": {
    normal: "この場面の点を消す",
    easy: "この 場面の 点を けす",
  },
  "thinking.curveHint": {
    normal: "場面の列をタップして、気持ちの点を置こう",
    easy: "場面の 列を タップして、気持ちの 点を おこう",
  },
  "thinking.oneWord": { normal: "{label}の一言", easy: "{label}の ひとこと" },
  "thinking.oneWordPlaceholder": {
    normal: "この場面の気持ちを一言で書こう",
    easy: "この 場面の 気持ちを ひとことで 書こう",
  },
  "thinking.clearPoint": { normal: "この点を消す", easy: "この 点を けす" },
  "thinking.tapPoint": {
    normal: "タップして点を置こう",
    easy: "タップして 点を おこう",
  },
  "thinking.tapFeeling": {
    normal: "タップして気持ちを置こう",
    easy: "タップして 気持ちを おこう",
  },
  "thinking.prevScene": { normal: "前の場面：", easy: "前の 場面：" },
  "thinking.ratioHint": {
    normal: "円をタップするか、スライダーで割合を決めよう",
    easy: "円を タップするか、スライダーで わりあいを きめよう",
  },
  "thinking.reordered": {
    normal:
      "並びが変わっていたので、最新の並びに直しました。もう一度お試しください。",
    easy: "ならびが かわっていたので、新しい ならびに なおしました。もう一回 やって みてください。",
  },
  "thinking.noCards": {
    normal: "まだカードがありません。",
    easy: "まだ カードが ありません。",
  },
  "thinking.noCardsHint": {
    normal: "まだカードがありません。下の欄から最初の手順を書いてください。",
    easy: "まだ カードが ありません。下の らんから さいしょの てじゅんを 書いて ください。",
  },
  "thinking.editing": { normal: "編集中", easy: "なおし中" },
  "thinking.noColor": { normal: "色なし" },
  "thinking.save": { normal: "保存する", easy: "ほぞんする" },
  "thinking.saveShort": { normal: "保存", easy: "ほぞん" },
  "thinking.cancel": { normal: "やめる" },
  "thinking.editCard": { normal: "内容を直す", easy: "なかみを なおす" },
  "thinking.deleteCardConfirm": {
    normal: "このカードを消しますか。",
    easy: "この カードを けしますか。",
  },
  "thinking.delete": { normal: "消す", easy: "けす" },
  "thinking.cardLockedByOther": {
    normal: "ほかの人がこのカードを直しています。",
    easy: "ほかの 人が この カードを なおしています。",
  },
  "thinking.nextStepPlaceholder": {
    normal: "次の手順を書く",
    easy: "つぎの てじゅんを 書く",
  },
  "thinking.addCard": { normal: "カードを足す", easy: "カードを たす" },
  "thinking.otherEditing": {
    normal: "ほかの人が編集中です",
    easy: "ほかの 人が なおしています",
  },
  "thinking.cardPlaceholder": {
    normal: "カードに書くこと",
    easy: "カードに 書く こと",
  },
  "thinking.add": { normal: "追加する", easy: "たす" },
  "thinking.writeCard": { normal: "＋カードを書く", easy: "＋カードを 書く" },
  "thinking.moveZone": { normal: "区切りを移す", easy: "くぎりを うつす" },
  "thinking.move": { normal: "移す", easy: "うつす" },
  "thinking.changeCard": { normal: "内容を変える", easy: "なかみを かえる" },
  "thinking.reallyDelete": { normal: "本当に削除する", easy: "本当に けす" },
  "thinking.deleteShort": { normal: "削除", easy: "けす" },
  "thinking.noWords": {
    normal: "まだ言葉がありません。",
    easy: "まだ ことばが ありません。",
  },
  "thinking.noWordsHint": {
    normal: "まだ言葉がありません。下の欄から中心に言葉を足してください。",
    easy: "まだ ことばが ありません。下の らんから まん中に ことばを たして ください。",
  },
  "thinking.expandFrom": {
    normal: "「{text}」から広げる言葉",
    easy: "「{text}」から ひろげる ことば",
  },
  "thinking.expandCenter": {
    normal: "中心から広げる言葉",
    easy: "まん中から ひろげる ことば",
  },
  "thinking.addChild": { normal: "子を足す", easy: "その 先に たす" },
  "thinking.addCenter": { normal: "中心に足す", easy: "まん中に たす" },
  "thinking.unselect": { normal: "選択をやめる", easy: "えらぶのを やめる" },
  "thinking.editWord": { normal: "言葉を直す", easy: "ことばを なおす" },
  "thinking.deleteWordConfirm": {
    normal: "この言葉を消しますか（子は親につなぎ直されます）。",
    easy: "この ことばを けしますか（その 先の ことばは 1つ 前の ことばに つながります）。",
  },
  // ── 0.208.0 で追加：第3段階の走査で見つかった生徒側の直書き文言 ──
  // 作品一覧の操作（CloudPanel）
  "cloud.signOut": { normal: "サインアウト" },
  "cloud.moreMenu": {
    normal: "作品一覧のその他",
    easy: "さくひんの いちらんの そのほか",
  },
  "cloud.more": { normal: "その他", easy: "そのほか" },
  "cloud.openTrash": { normal: "ごみ箱を開く", easy: "ごみばこを ひらく" },
  "cloud.closeTrash": { normal: "ごみ箱を閉じる", easy: "ごみばこを とじる" },
  "cloud.backup": {
    normal: "バックアップと復元",
    easy: "コピーを とる・もとに もどす",
  },
  // 画面上部の参加の表示（App の参加者向け部分）
  "presence.viewOnly": { normal: "閲覧のみ", easy: "見るだけ" },
  "presence.waiting": {
    normal: "担当ページの準備待ち",
    easy: "じぶんの ページの じゅんびを まっています",
  },
  "presence.scoped": {
    normal: "指定範囲を編集",
    easy: "きめられた ところを なおせます",
  },
  "presence.all": { normal: "スライドを編集", easy: "スライドを なおせます" },
  "presence.members": {
    normal: "{n}人が参加中",
    easy: "{n}人が さんかしています",
  },
  // 保存の状態（saveState / SaveState）
  "save.cloudSaved": {
    normal: "クラウドに保存済み（自動保存）",
    easy: "ほぞんしました（じどうで ほぞん）",
  },
  "save.cloudSaving": { normal: "クラウドに保存中", easy: "ほぞんしています" },
  "save.reconnecting": {
    normal: "再接続中・端末に一時保存",
    easy: "つなぎなおしています・このタブレットに ひとまず ほぞん",
  },
  "save.stopped": {
    normal: "共有停止・復旧を確認",
    easy: "みんなで つかうのが とまりました・もとに もどせるか 見てください",
  },
  "save.recovery": {
    normal: "一時保存の復旧を確認",
    easy: "ひとまず ほぞんした ものを もどせるか 見てください",
  },
  "save.notesRetry": {
    normal: "付箋{n}件を再試行",
    easy: "ふせん {n}まいを もう一回 ほぞんします",
  },
  "save.notesSaving": { normal: "付箋を保存中", easy: "ふせんを ほぞん中" },
  "save.bodySaved": {
    normal: "本文は保存済み（自動保存）・{notes}",
    easy: "なかみは ほぞんしました（じどうで ほぞん）・{notes}",
  },
  "save.detail": {
    normal:
      "本文と付箋の保存状態です。端末へ書き出すJSONには付箋・共有設定・過去の版は含みません。",
    easy: "なかみと ふせんが ほぞんされたかを 出しています。このタブレットに ファイル（JSON）で ほぞんする ときは、ふせん・みんなで つかう せってい・前の ばんは 入りません。",
  },
  // アンケート結果の見出し文（surveyResults / SurveyResultCaption）
  "surveyResult.count": { normal: "{n}人が回答", easy: "{n}人が こたえました" },
  "surveyResult.multiple": {
    normal: "・複数選択（各項目の件数）",
    easy: "・いくつでも えらぶ（それぞれの 数）",
  },
  "surveyResult.linked": {
    normal: " ／ アンケートと自動連動",
    easy: " ／ アンケートと いっしょに かわります",
  },
  // アンケートの生徒側タブ（SurveyPanel の生徒向け分岐）
  "survey.privacyNote": {
    normal:
      "回答者名・メールアドレスと回答内容はホストが確認します。ホストが共有した回答・氏名は他の参加者にも表示されます。メールアドレスは共有されません。",
    easy: "名前・メールアドレスと こたえは 先生が 見ます。先生が みんなに 見せた こたえと 名前は、ほかの 人にも 見えます。メールアドレスは 見せません。",
  },
  "survey.needWork": {
    normal:
      "アンケートはクラウドの作品で使えます。「クラウド」から作品を作成または開いて、参加者を招待してください。",
    easy: "アンケートは ほぞんした さくひんで つかえます。「クラウド」から さくひんを つくるか ひらいて、さんかする 人を よんで ください。",
  },
  "survey.noneOpen": {
    normal: "現在、公開されているアンケートはありません。",
    easy: "いま 出ている アンケートは ありません。",
  },
  "survey.kindSingleList": { normal: "単一選択", easy: "1つ えらぶ" },
  "survey.answered": { normal: " · 回答済み", easy: " · こたえました" },
  "survey.answerSaved": {
    normal: "回答を保存しました。受付中は変更できます。",
    easy: "こたえを ほぞんしました。うけつけ中は かえられます。",
  },
  "survey.pick": {
    normal: "一覧からアンケートを選んでください。",
    easy: "いちらんから アンケートを えらんで ください。",
  },
  "survey.storageNote": {
    normal:
      "質問と回答はクラウドに保存されます。JSONや完全バックアップには含まれません。回答結果はCSVで保存でき、集計結果はスライドへ挿入して残せます。",
    easy: "しつもんと こたえは インターネットに ほぞんされます。ファイル（JSON）や ぜんぶの バックアップには 入りません。こたえは CSVで ほぞんでき、みんなの こたえは スライドに 入れて のこせます。",
  },
  // ワークシートの生徒側タブ（WorksheetPanel の生徒向け分岐）
  "ws.needWork": {
    normal:
      "クラウドの共有作品で利用できます。作品を共有して開くと、ホストがワークシートを作成し、参加者が自分のアカウントで入力できます。",
    easy: "みんなで つかう さくひんで つかえます。さくひんを みんなで つかう ように して ひらくと、先生が ワークシートを つくり、さんかする 人が じぶんの アカウントで 書けます。",
  },
  "ws.privacyNote": {
    normal:
      "ホストは名前・メールアドレスと最新の保存内容を確認できます。ホストが共有した回答・氏名は他の参加者にも表示されます。メールアドレスは共有されません。",
    easy: "先生は 名前・メールアドレスと さいごに ほぞんした ことを 見られます。先生が みんなに 見せた こたえと 名前は、ほかの 人にも 見えます。メールアドレスは 見せません。",
  },
  "ws.none": {
    normal: "まだワークシートがありません。",
    easy: "まだ ワークシートが ありません。",
  },
  "ws.pick": {
    normal: "ワークシートを選択してください。",
    easy: "ワークシートを えらんで ください。",
  },
  // みんなの回答の生徒側タブ（ResponseGalleryPanel の生徒向け分岐）
  "gallery.panelTitle": {
    normal: "スライドで回答を共有",
    easy: "こたえを スライドで みんなに 見せる",
  },
  "gallery.sharedCount": {
    normal: "{n}枚の回答スライドが共有されています。",
    easy: "こたえの スライドを {n}まい みんなに 見せています。",
  },
  "gallery.waitHost": {
    normal: "ホストが共有すると、ここから回答スライドを閲覧できます。",
    easy: "先生が みんなに 見せると、ここから こたえの スライドを 見られます。",
  },
  "gallery.openShared": {
    normal: "共有された回答を開く",
    easy: "みんなの こたえを ひらく",
  },
  // みんなの回答ギャラリーの作成者見出し（ResponseGalleryView）
  "gallery.authorName": { normal: "{name}さん" },
  // @@SECTIONS
} as const satisfies Record<string, StudentTextEntry>;

export type StudentTextKey = keyof typeof STUDENT_TEXT;
export type TextVars = Record<string, string | number>;

/**
 * Keys that deliberately have no `easy` wording (0.208.0): the normal
 * wording is already plain enough for the easy mode and is shown as it is.
 * Every other key must have `easy` — src/studentText.test.ts fails when a
 * key lacks it and is not listed here, and when a listed key gains `easy`.
 * Add a key here only with the reason it needs no rewording.
 */
export const EASY_NOT_NEEDED: Partial<Record<StudentTextKey, string>> = {
  // 学校で日常的に使うカタカナ語。言いかえるとかえって通じにくい。
  "forms.survey": "「アンケート」は授業で日常的に使う平易なカタカナ語",
  // 同上。先生が配るプリントと同じ呼び名にそろえる。
  "forms.worksheet": "「ワークシート」は授業で日常的に使う平易なカタカナ語",
  // 見出しの頭に付く語だけで、漢字を含まない。
  "survey.heading": "「アンケート ·」は平易なカタカナ語の見出し",
  // 漢字は「見」（1年）だけで、すでにやさしい言い方。
  "follow.notesOpen": "「ノートを見る」は1年の漢字だけの平易な言い方",
  // 平易なカタカナ語。生徒もスライドと呼んでいる。
  "gallery.wordSlide": "「スライド」は平易なカタカナ語",
  // 同上（並べ方の切り替えボタン）。
  "gallery.bySlide": "「スライドごと」は平易なカタカナ語",
  // 道具の名前。平易なカタカナ語。
  "draw.pen": "「ペン」は平易なカタカナ語の道具名",
  // 漢字は「色」（2年）で目安の3年以内。
  "thinking.noColor": "「色なし」は2年の漢字で目安の範囲内",
  // ひらがなだけの言い方。
  "thinking.cancel": "「やめる」はひらがなだけの言い方",
  // Google の画面に出る操作名と同じにする（言いかえると対応がとれない）。
  "cloud.signOut":
    "「サインアウト」は Google の画面と同じ操作名。言いかえると対応がとれない",
  // 名前に「さん」を付けるだけで、言いかえる語がない。
  "gallery.authorName": "「{name}さん」は名前に敬称を付けるだけ",
};

/** Fill `{name}` slots; unknown names are left as written. */
export function fillText(text: string, vars?: TextVars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (slot, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name)
      ? String(vars[name])
      : slot,
  );
}

/** The wording of `key` for `mode`; the easy mode falls back to normal. */
export function studentText(
  mode: DisplayMode,
  key: StudentTextKey,
  vars?: TextVars,
): string {
  const entry: StudentTextEntry = STUDENT_TEXT[key];
  const text = mode === "easy" && entry.easy ? entry.easy : entry.normal;
  return fillText(text, vars);
}

/** Keys still showing the normal wording in the easy mode. */
export function keysWithoutEasy(): StudentTextKey[] {
  return (Object.keys(STUDENT_TEXT) as StudentTextKey[]).filter(
    (key) => !(STUDENT_TEXT[key] as StudentTextEntry).easy,
  );
}
