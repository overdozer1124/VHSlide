/** Wording and pictures of the introduction page (1.4.0, redesigned in
 * 1.5.1). The pictures are the manual's own captures; introPage.test.ts
 * checks that they exist. */
export const introHero = {
  label: "授業のためのスライドアプリ",
  title: "授業のスライドを、みんなで作る・集める・発表する。",
  text: "スライドを縦と横に並べて、授業の流れをひと目で。クラスや班で一緒に作り、アンケートやワークシートで答えを集めて、そのまま発表できます。",
  note: "Googleアカウントで、すぐに始められます",
};
/** The drawn map uses the same headings as the first capture. */
export const introMap = {
  label:
    "スライドを行と列に並べた全体マップのイメージ。上下左右に移動して発表できます",
  rows: ["はじめに", "調べる", "まとめる"],
  columns: ["めあて", "見つける", "考える"],
  across: "よこは「くわしい説明」",
  down: "たては「次の話題」",
};
export const introScreensTitle =
  "見わたす・作る・映す。授業の流れが、ひとつの画面で。";
export const introImages = [
  {
    src: "manual/ch02/assets/cap-map.jpg",
    alt: "行と列に並んだスライドの一覧を表示した全体マップの画面",
    title: "全体マップで、見わたす",
    text: "スライドを縦と横に並べて、授業の流れを見わたせます。よこは「くわしい説明」、たては「次の話題」。発表も上下左右に進めるので、寄り道や深掘りもその場でできます。",
  },
  {
    src: "manual/ch02/assets/cap-editor.jpg",
    alt: "1枚のスライドに文字と絵を置いて編集している画面",
    title: "1枚ずつ、みんなで作る",
    text: "文字・画像・図形・フォームを置いて、1枚ずつ作れます。班ごとに分かれて、協力して仕上げることもできます。",
  },
  {
    src: "manual/ch02/assets/cap-present.jpg",
    alt: "スライドを画面いっぱいに映した発表の画面",
    title: "画面いっぱいに、発表する",
    text: "作ったスライドを、画面いっぱいに映して発表できます。集めた答えも、その流れのまま共有できます。",
  },
];
export const introFeatures = [
  {
    title: "スライド作りと発表",
    text: "スライドを面に並べて、順番に発表できます",
  },
  {
    title: "回答を集めるフォーム",
    text: "アンケートやワークシートで、みんなの答えを集められます",
  },
  {
    title: "思考ツール",
    text: "ウェブマップやベン図などで、考えを整理できます",
  },
  {
    title: "グループ（班）",
    text: "班ごとに分かれて、協力して作れます",
  },
  {
    title: "やさしい表示",
    text: "言葉をやさしく切り替えられます",
  },
  {
    title: "学びの記録",
    text: "取り組みを残して、ふり返りに使えます",
  },
];
export const introStepsTitle = "はじめかたは、3ステップ";
export const introSteps = [
  { title: "ログインする", text: "Googleアカウントを使います" },
  {
    title: "作品を作る／招待で参加する",
    text: "新しく作るか、もらった招待リンクを開きます",
  },
  {
    title: "スライドを作って発表・回答する",
    text: "みんなで作り、答えを集めて、発表します",
  },
];
export const introClosing = {
  title: "次の授業で、さっそく使ってみませんか。",
  text: "ログインして新しく作るか、もらった招待リンクを開くだけ。",
};
