import type { Deck } from "./model.ts";
import { cellKey } from "./tableData.ts";

/** A rubric read from a slide table: one row per criterion, one
 * column per level (A/B/C…). Lesson decks built by the lesson skill
 * place this table on a rubric slide; any table whose first header
 * cell reads 「観点」 counts, whoever made it. */
export type Rubric = {
  levels: string[];
  criteria: { name: string; levels: string[] }[];
};

function tableRubric(table: {
  rows: string[];
  columns: string[];
  cells: Record<string, string>;
}): Rubric | undefined {
  const { rows, columns, cells } = table;
  if (rows.length < 2 || columns.length < 2) return undefined;
  const cell = (r: string, c: string) => (cells[cellKey(r, c)] ?? "").trim();
  if (cell(rows[0], columns[0]) !== "観点") return undefined;
  const levels = columns.slice(1).map((c) => cell(rows[0], c));
  if (levels.some((l) => !l)) return undefined;
  const criteria = rows.slice(1).flatMap((r) => {
    const name = cell(r, columns[0]);
    if (!name) return [];
    return [{ name, levels: columns.slice(1).map((c) => cell(r, c)) }];
  });
  return criteria.length ? { levels, criteria } : undefined;
}

export type DeckRubrics = {
  /** Rubric per map row, keyed `${sheetId}:${y}`. */
  byRow: Map<string, Rubric>;
  /** Set when every rubric in the deck is the same one (the usual
   * single-lesson deck, whose rubric slide appears twice in the
   * same row and dedupes here). Rows without their own rubric fall
   * back to it. */
  fallback?: Rubric;
};

export function extractRubrics(deck: Deck): DeckRubrics {
  const byRow = new Map<string, Rubric>();
  for (const slide of deck.slides) {
    for (const e of slide.elements) {
      if (e.type !== "table" || !e.table) continue;
      const rubric = tableRubric(e.table);
      if (!rubric) continue;
      const key = `${slide.sheetId ?? "main"}:${slide.y}`;
      if (!byRow.has(key)) byRow.set(key, rubric);
    }
  }
  const distinct = new Map<string, Rubric>();
  for (const rubric of byRow.values())
    distinct.set(JSON.stringify(rubric), rubric);
  return {
    byRow,
    fallback: distinct.size === 1 ? [...distinct.values()][0] : undefined,
  };
}

/** Map row (`${sheetId}:${y}`) for every placed item, keyed
 * `${kind}:${refId}`. Unlike the learning record's own placements,
 * this also counts answer fields placed on slides, which is how
 * lesson decks place their worksheets. First placement wins, in
 * map order (sheet → row → column). */
export function itemRows(deck: Deck, deckId: string): Map<string, string> {
  const sheets = deck.sheets?.length ? deck.sheets : [{ id: "main", name: "" }];
  const sheetOrder = new Map(sheets.map((s, i) => [s.id, i]));
  const ordered = [...deck.slides].sort(
    (a, b) =>
      (sheetOrder.get(a.sheetId ?? "main") ?? 0) -
        (sheetOrder.get(b.sheetId ?? "main") ?? 0) ||
      a.y - b.y ||
      a.x - b.x,
  );
  const map = new Map<string, string>();
  const put = (key: string, slide: Deck["slides"][number]) => {
    if (!map.has(key)) map.set(key, `${slide.sheetId ?? "main"}:${slide.y}`);
  };
  for (const slide of ordered) {
    for (const el of slide.elements) {
      if (el.worksheet?.deckId === deckId)
        put(`worksheet:${el.worksheet.worksheetId}`, slide);
      if (el.survey?.deckId === deckId)
        put(`survey:${el.survey.surveyId}`, slide);
      if (el.thinking?.deckId === deckId)
        put(`thinking:${el.thinking.toolId}`, slide);
      const rf = el.responseField;
      if (rf?.deckId === deckId) {
        if (rf.source === "worksheet") put(`worksheet:${rf.worksheetId}`, slide);
        if (rf.source === "survey") put(`survey:${rf.surveyId}`, slide);
      }
    }
  }
  return map;
}

export function rubricText(rubric: Rubric): string {
  return rubric.criteria
    .map((c) =>
      [
        `観点：${c.name}`,
        ...c.levels.map(
          (text, i) => `${rubric.levels[i] ?? `段階${i + 1}`}：${text}`,
        ),
      ].join("\n"),
    )
    .join("\n");
}
