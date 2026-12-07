// 集合（全員の画面の同期）がかかった瞬間に、入力途中の内容を裏で
// 保存するための合図。ゲスト側で App が follow の開始を検知して出し、
// 回答の保存（AnswerStore）とスライド文字の編集（Canvas）が受け取る。
// 集合の解除時にゲストは表示されていたスライドに留まるため、入力の
// 続きに戻ることはしない。その代わりに、この合図で未保存の入力を
// その場で保存し切る。
export const BACKGROUND_SAVE_EVENT = "vhslide:background-save";

export function requestBackgroundSave(): void {
  window.dispatchEvent(new Event(BACKGROUND_SAVE_EVENT));
}

export function onBackgroundSave(handler: () => void): () => void {
  window.addEventListener(BACKGROUND_SAVE_EVENT, handler);
  return () => window.removeEventListener(BACKGROUND_SAVE_EVENT, handler);
}
