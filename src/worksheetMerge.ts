import type { Deck, Element } from "./model";
import type { WorksheetDefinition, WorksheetField } from "./worksheets";

/**
 * ワークシートの統合で、統合元の項目が統合先のどの項目になったか。
 * 統合（appendWorksheetFields, preserveIds）は統合元の項目を順に末尾へ
 * 足し、id がぶつからなければそのまま使い、ぶつかれば新しい id にする。
 * 統合前後の統合先から、その対応を読み取る。
 */
export function mergedFieldMap(
  targetBefore: WorksheetDefinition,
  source: WorksheetDefinition,
  targetAfter: WorksheetDefinition,
): Map<string, string> {
  const map = new Map<string, string>();
  const appended = targetAfter.fields.slice(targetBefore.fields.length);
  if (appended.length === source.fields.length) {
    source.fields.forEach((f, i) => map.set(f.id, appended[i].id));
    return map;
  }
  // 想定と違う形（別の画面の編集が重なったなど）：id が残ったものだけ。
  const before = new Set(targetBefore.fields.map((f) => f.id));
  for (const f of source.fields)
    if (!before.has(f.id) && targetAfter.fields.some((t) => t.id === f.id))
      map.set(f.id, f.id);
  return map;
}

export type WorksheetMergeInfo = {
  deckId: string;
  sourceId: string;
  targetId: string;
  fieldMap: Map<string, string>;
  fields: WorksheetField[];
};

/**
 * 統合で消える統合元を指していた結びつけ（スライドに置いた回答欄・
 * 項目のグラフ・アプリの出力の保存先）を、統合先の対応する項目へ付け替える。
 * 対応の分からないものはそのまま（表示・保存されないだけ）。
 */
export function rebindMergedWorksheet(
  book: Deck,
  info: WorksheetMergeInfo,
): Deck {
  const fromSource = (deckId: string, worksheetId: string) =>
    deckId === info.deckId && worksheetId === info.sourceId;
  let changed = false;
  const slides = book.slides.map((slide) => {
    let slideChanged = false;
    const elements = slide.elements.map((old): Element => {
      let next = old;
      const field = next.responseField;
      if (
        field?.source === "worksheet" &&
        fromSource(field.deckId, field.worksheetId)
      ) {
        const id = info.fieldMap.get(field.field.id);
        const target = info.fields.find((f) => f.id === id);
        if (target)
          next = {
            ...next,
            responseField: {
              ...field,
              worksheetId: info.targetId,
              field: target,
            },
          };
      }
      const result = next.worksheetResult;
      if (result && fromSource(result.deckId, result.worksheetId)) {
        const id = info.fieldMap.get(result.fieldId);
        if (id)
          next = {
            ...next,
            worksheetResult: {
              ...result,
              worksheetId: info.targetId,
              fieldId: id,
            },
          };
      }
      if (
        next.embed?.outputs?.some((l) => fromSource(l.deckId, l.worksheetId))
      ) {
        const outputs = next.embed.outputs.map((link) => {
          if (!fromSource(link.deckId, link.worksheetId)) return link;
          const id = info.fieldMap.get(link.fieldId);
          return id
            ? { ...link, worksheetId: info.targetId, fieldId: id }
            : link;
        });
        next = { ...next, embed: { ...next.embed, outputs } };
      }
      if (next !== old) slideChanged = true;
      return next;
    });
    if (!slideChanged) return slide;
    changed = true;
    return { ...slide, elements };
  });
  return changed ? { ...book, slides } : book;
}
