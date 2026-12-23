import type { HistorySQL } from "./historyStore.ts";
import { validateDrawingValue } from "./drawingScene.ts";
import { featureVersionSchema, versionTriggers } from "./featureVersions.ts";
import { SurveyError } from "./surveys.ts";
// The template default guidance for text fields. Drawing fields created
// from templates or switched from text used to inherit it, where it makes
// no sense as an instruction; parseWorksheet treats it as unset there.
export const TEXT_PLACEHOLDER_DEFAULT = "ここに自分の考えを入力";
export type WorksheetField = {
  id: string;
  label: string;
  kind:
    | "text"
    | "checkbox"
    | "single"
    | "multiple"
    | "radar"
    | "drawing"
    | "free"
    | "order";
  options: string[];
  placeholder: string;
  section: string;
  sectionId?: string;
  wide: boolean;
  reason?: boolean;
  aggregatePublic?: boolean;
  hideLabel?: boolean;
  labelLayout?: "left";
  labelVertical?: boolean;
  labelCompact?: boolean;
  optionsVertical?: boolean;
  orderAsListed?: boolean;
  widthPercent?: number;
  inputHeight?: number;
  fontSize?: number;
  radar?: { axes: string[]; series: string[]; min: number; max: number };
};
export type WorksheetDefinition = {
  title: string;
  description: string;
  sections?: { id: string; title: string }[];
  fields: WorksheetField[];
  fontSize?: number;
  modalLayout?: {
    items: { id: string; x: number; y: number; w: number; h: number }[];
  };
};
export type WorksheetBinding = WorksheetDefinition & {
  deckId: string;
  worksheetId: string;
};
export type WorksheetValues = Record<
  string,
  string | boolean | (number | null)[]
>;
export const worksheetReasonKey = (id: string) => `${id}:reason`;
export type WorksheetResponse = {
  respondentId: string;
  name: string;
  email: string;
  values: WorksheetValues;
  updated: number;
};
export type WorksheetView = WorksheetDefinition & {
  id: string;
  status: "draft" | "open" | "closed";
  created: number;
  own?: WorksheetResponse;
  results?: { responses: WorksheetResponse[] };
  summaries?: Record<string, { count: number; counts: number[] }>;
};
function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new SurveyError(status, message);
}
const str = (v: unknown, max: number) =>
  typeof v === "string" && v.length <= max;
// ワークシート1件あたりの入力欄の上限。作品全体の回答欄は少数の
// ワークシートに集まるため、ページ複製（複製のたびに項目が増える）でも
// 届きにくい値にする（2026-12-22 に40から引き上げ）。
export const WORKSHEET_FIELD_MAX = 120;

export function parseWorksheet(value: unknown): WorksheetDefinition {
  const v = value as WorksheetDefinition;
  check(
    v && str(v.title, 200) && v.title.trim() && str(v.description, 1000),
    "タイトル・説明を確認してください。",
  );
  const validSize = (value: unknown, min: number, max: number) =>
    value === undefined ||
    (typeof value === "number" &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max);
  check(
    validSize(v.fontSize, 12, 60),
    "文字の大きさは12〜60で入力してください。",
  );
  check(
    Array.isArray(v.fields) &&
      v.fields.length > 0 &&
      v.fields.length <= WORKSHEET_FIELD_MAX,
    `入力欄は1〜${WORKSHEET_FIELD_MAX}項目です。`,
  );
  const ids = new Set<string>();
  let sections: WorksheetDefinition["sections"];
  if (v.sections !== undefined) {
    check(
      Array.isArray(v.sections) && v.sections.length <= 40,
      "セクションを確認してください。",
    );
    const sectionIds = new Set<string>();
    sections = v.sections.map((s) => {
      check(
        s &&
          typeof s.id === "string" &&
          /^[a-zA-Z0-9_-]{1,60}$/.test(s.id) &&
          !sectionIds.has(s.id) &&
          str(s.title, 200),
        "セクションを確認してください。",
      );
      sectionIds.add(s.id);
      return { id: s.id, title: s.title };
    });
  }
  const fields = v.fields.map((f) => {
    check(
      f &&
        typeof f.id === "string" &&
        /^[a-zA-Z0-9_-]{1,60}$/.test(f.id) &&
        !["__proto__", "constructor", "prototype"].includes(f.id) &&
        !ids.has(f.id),
      "入力欄のIDが不正です。",
    );
    check(
      validSize(f.widthPercent, 20, 100) &&
        validSize(f.inputHeight, 32, 400) &&
        validSize(f.fontSize, 12, 60),
      "入力欄の幅・高さ・文字の大きさを確認してください。",
    );
    ids.add(f.id);
    check(
      f.sectionId === undefined ||
        (typeof f.sectionId === "string" &&
          /^[a-zA-Z0-9_-]{1,60}$/.test(f.sectionId) &&
          (!sections ||
            sections.some(
              (s) => s.id === f.sectionId && s.title === f.section,
            ))),
      "セクションの設定を確認してください。",
    );
    check(!sections || !!f.sectionId, "入力欄のセクションを確認してください。");
    check(
      str(f.label, 200) &&
        f.label.trim() &&
        str(f.placeholder, 200) &&
        str(f.section, 200) &&
        typeof f.wide === "boolean" &&
        [
          "text",
          "checkbox",
          "single",
          "multiple",
          "radar",
          "drawing",
          "free",
          "order",
        ].includes(f.kind),
      "入力欄の設定を確認してください。",
    );
    check(
      Array.isArray(f.options) &&
        (f.kind === "single" || f.kind === "multiple" || f.kind === "order"
          ? f.options.length >= 2 && f.options.length <= 10
          : f.options.length === 0) &&
        f.options.every((o) => str(o, 100) && o.trim()) &&
        new Set(f.options).size === f.options.length,
      "選択肢は重複しない2〜10項目です。",
    );
    check(
      f.reason === undefined ||
        (typeof f.reason === "boolean" &&
          (f.kind === "single" || f.kind === "multiple")),
      "理由欄の設定を確認してください。",
    );
    check(
      f.aggregatePublic === undefined ||
        (typeof f.aggregatePublic === "boolean" &&
          (f.kind === "single" || f.kind === "multiple")),
      "集計の公開設定を確認してください。",
    );
    check(
      f.optionsVertical === undefined ||
        (typeof f.optionsVertical === "boolean" &&
          (f.kind === "single" || f.kind === "multiple")),
      "選択肢の並びの設定を確認してください。",
    );
    check(
      f.hideLabel === undefined ||
        (typeof f.hideLabel === "boolean" && f.kind !== "checkbox"),
      "項目名の表示設定を確認してください。",
    );
    check(
      (f.labelLayout === undefined ||
        (f.labelLayout === "left" && f.kind !== "checkbox")) &&
        (f.labelVertical === undefined ||
          (typeof f.labelVertical === "boolean" && f.kind !== "checkbox")) &&
        (f.labelCompact === undefined ||
          (typeof f.labelCompact === "boolean" && f.kind !== "checkbox")),
      "見出しの表示設定を確認してください。",
    );
    check(
      f.orderAsListed === undefined ||
        (typeof f.orderAsListed === "boolean" && f.kind === "order"),
      "並び替え前の表示設定を確認してください。",
    );
    if (f.kind === "radar") {
      const radar = f.radar;
      const validLabels = (
        labels: unknown,
        min: number,
        max: number,
      ): labels is string[] =>
        Array.isArray(labels) &&
        labels.length >= min &&
        labels.length <= max &&
        labels.every((label) => str(label, 80) && label.trim()) &&
        new Set(labels.map((label) => label.trim())).size === labels.length;
      check(
        radar &&
          validLabels(radar.axes, 3, 10) &&
          validLabels(radar.series, 1, 4) &&
          Number.isInteger(radar.min) &&
          Number.isInteger(radar.max) &&
          radar.min >= 0 &&
          radar.max <= 100 &&
          radar.min < radar.max,
        "レーダーチャートの項目・系列・数値の範囲を確認してください。",
      );
    } else
      check(
        f.radar === undefined,
        "レーダーチャートの設定を確認してください。",
      );
    return {
      id: f.id,
      label: f.label.trim(),
      kind: f.kind,
      options: [...f.options],
      placeholder:
        (f.kind === "drawing" || f.kind === "free") &&
        f.placeholder === TEXT_PLACEHOLDER_DEFAULT
          ? ""
          : f.placeholder,
      section: f.section,
      ...(f.sectionId !== undefined ? { sectionId: f.sectionId } : {}),
      wide: f.wide,
      ...(f.reason ? { reason: true } : {}),
      ...(f.aggregatePublic ? { aggregatePublic: true } : {}),
      ...(f.hideLabel ? { hideLabel: true } : {}),
      ...(f.labelLayout ? { labelLayout: f.labelLayout } : {}),
      ...(f.labelVertical ? { labelVertical: true } : {}),
      ...(f.labelCompact ? { labelCompact: true } : {}),
      ...(f.optionsVertical ? { optionsVertical: true } : {}),
      ...(f.orderAsListed ? { orderAsListed: true } : {}),
      ...(f.widthPercent !== undefined ? { widthPercent: f.widthPercent } : {}),
      ...(f.inputHeight !== undefined ? { inputHeight: f.inputHeight } : {}),
      ...(f.fontSize !== undefined ? { fontSize: f.fontSize } : {}),
      ...(f.radar
        ? {
            radar: {
              axes: f.radar.axes.map((v) => v.trim()),
              series: f.radar.series.map((v) => v.trim()),
              min: f.radar.min,
              max: f.radar.max,
            },
          }
        : {}),
    };
  });
  let modalLayout: WorksheetDefinition["modalLayout"];
  if (v.modalLayout !== undefined) {
    const layout = v.modalLayout;
    check(
      layout &&
        Array.isArray(layout.items) &&
        layout.items.length <= fields.length,
      "レイアウトを確認してください。",
    );
    const placed = new Set<string>();
    modalLayout = {
      items: layout.items.map((item) => {
        check(
          item &&
            typeof item.id === "string" &&
            ids.has(item.id) &&
            !placed.has(item.id) &&
            validSize(item.x, 0, 950) &&
            validSize(item.y, 0, 10000) &&
            validSize(item.w, 50, 1000) &&
            validSize(item.h, 60, 3000) &&
            item.x + item.w <= 1000 &&
            item.y + item.h <= 11000,
          "レイアウトの位置・大きさを確認してください。",
        );
        placed.add(item.id);
        return { id: item.id, x: item.x, y: item.y, w: item.w, h: item.h };
      }),
    };
  }
  return {
    title: v.title.trim(),
    description: v.description,
    fields,
    ...(sections ? { sections } : {}),
    ...(v.fontSize !== undefined ? { fontSize: v.fontSize } : {}),
    ...(modalLayout ? { modalLayout } : {}),
  };
}
export function parseWorksheetBinding(value: unknown): WorksheetBinding {
  const v = value as WorksheetBinding;
  check(
    v &&
      /^[a-f0-9-]{36}$/.test(v.deckId) &&
      /^[a-f0-9-]{36}$/.test(v.worksheetId),
    "ワークシートの参照が不正です。",
  );
  return { ...parseWorksheet(v), deckId: v.deckId, worksheetId: v.worksheetId };
}
export function parseWorksheetValues(
  sheet: WorksheetDefinition,
  input: unknown,
): WorksheetValues {
  check(
    input && typeof input === "object" && !Array.isArray(input),
    "入力内容を確認してください。",
  );
  const v = input as WorksheetValues;
  check(
    Object.keys(v).every((k) =>
      sheet.fields.some(
        (f) => f.id === k || (f.reason && worksheetReasonKey(f.id) === k),
      ),
    ),
    "存在しない入力欄です。",
  );
  const result: WorksheetValues = {};
  for (const f of sheet.fields) {
    const x =
      (Object.hasOwn(v, f.id) ? v[f.id] : undefined) ??
      (f.kind === "text" || f.kind === "drawing" || f.kind === "free"
        ? ""
        : f.kind === "checkbox"
          ? false
          : []);
    if (f.kind === "text") check(str(x, 2000), "記述欄は2000文字までです。");
    else if (f.kind === "drawing")
      check(
        validateDrawingValue(x),
        "画像・手描きの回答を確認してください。",
      );
    else if (f.kind === "free")
      check(validateDrawingValue(x), "自由入力の回答を確認してください。");
    else if (f.kind === "checkbox")
      check(typeof x === "boolean", "チェック項目が不正です。");
    else if (f.kind === "radar")
      check(
        Array.isArray(x) &&
          (x.length === 0 ||
            x.length === f.radar!.axes.length * f.radar!.series.length) &&
          x.every(
            (n) =>
              n === null ||
              (typeof n === "number" &&
                Number.isInteger(n) &&
                n >= f.radar!.min &&
                n <= f.radar!.max),
          ),
        "数値は指定された範囲の整数で入力してください。",
      );
    else
      check(
        Array.isArray(x) &&
          x.length <= (f.kind === "single" ? 1 : 10) &&
          x.every(
            (i) =>
              typeof i === "number" &&
              Number.isInteger(i) &&
              i >= 0 &&
              i < f.options.length,
          ) &&
          new Set(x).size === x.length,
        "選択内容が不正です。",
      );
    result[f.id] = x;
    if (f.reason) {
      const key = worksheetReasonKey(f.id);
      const reason = v[key] ?? "";
      check(str(reason, 2000), "理由欄は2000文字までです。");
      result[key] = reason;
    }
  }
  return result;
}
export const worksheetSchema =
  `CREATE TABLE IF NOT EXISTS worksheets(id TEXT PRIMARY KEY,deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,definition TEXT NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS worksheets_deck ON worksheets(deck); CREATE TABLE IF NOT EXISTS worksheet_answers(worksheet TEXT NOT NULL REFERENCES worksheets(id) ON DELETE CASCADE,author TEXT NOT NULL,value TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(worksheet,author));` +
  featureVersionSchema +
  versionTriggers("worksheets", "worksheets", (a) => `${a}.deck`) +
  versionTriggers(
    "worksheet_answers",
    "worksheets",
    // On a cascading delete the parent sheet is already gone, so the
    // lookup yields NULL; bump a throwaway counter instead of failing.
    (a) => `COALESCE((SELECT deck FROM worksheets WHERE id=${a}.worksheet),'')`,
  );
export function worksheetList(
  sql: HistorySQL,
  deck: string,
  actor: string,
  host: boolean,
): WorksheetView[] {
  return [
    ...sql(
      "SELECT * FROM worksheets WHERE deck=? ORDER BY created DESC,id",
      deck,
    ),
  ]
    .filter((r) => host || r.status !== "draft")
    .map((r) => {
      const sheet: WorksheetView = {
        ...JSON.parse(r.definition),
        id: r.id,
        status: r.status,
        created: r.created,
      };
      const answer = (a: Record<string, any>): WorksheetResponse => ({
        respondentId: a.author,
        name: a.name || "名前未登録",
        email: a.email || "",
        values: JSON.parse(a.value),
        updated: a.updated,
      });
      const own = [
        ...sql(
          "SELECT a.*,u.name,u.email FROM worksheet_answers a LEFT JOIN users u ON u.id=a.author WHERE a.worksheet=? AND a.author=?",
          r.id,
          actor,
        ),
      ][0];
      if (own) sheet.own = answer(own);
      if (host)
        sheet.results = {
          responses: [
            ...sql(
              "SELECT a.*,u.name,u.email FROM worksheet_answers a LEFT JOIN users u ON u.id=a.author LEFT JOIN members m ON m.deck=? AND m.user_id=a.author LEFT JOIN (SELECT deck,user_id,MIN(rank) AS rank FROM recipients WHERE user_id IS NOT NULL GROUP BY deck,user_id) r ON r.deck=m.deck AND r.user_id=a.author WHERE a.worksheet=? ORDER BY CASE WHEN r.rank IS NULL THEN 1 ELSE 0 END,r.rank,CASE WHEN m.rowid IS NULL THEN 1 ELSE 0 END,m.rowid,a.author",
              deck,
              r.id,
            ),
          ].map(answer),
        };
      const aggregated = sheet.fields.filter(
        (f) =>
          (f.kind === "single" || f.kind === "multiple") &&
          (host || f.aggregatePublic),
      );
      if (aggregated.length) {
        const rows = [
          ...sql("SELECT value FROM worksheet_answers WHERE worksheet=?", r.id),
        ].map((row) => JSON.parse(row.value) as WorksheetValues);
        sheet.summaries = Object.fromEntries(
          aggregated.map((field) => {
            const counts = field.options.map(() => 0);
            let count = 0;
            for (const row of rows) {
              const value = row[field.id];
              if (!Array.isArray(value) || !value.length) continue;
              count++;
              for (const index of new Set(value))
                if (
                  typeof index === "number" &&
                  Number.isInteger(index) &&
                  index >= 0 &&
                  index < counts.length
                )
                  counts[index]++;
            }
            return [field.id, { count, counts }];
          }),
        );
      }
      return sheet;
    });
}
/** Fields of a source definition selected for copying: everything
 * when no selection is given, otherwise the listed fields plus every
 * field in the listed sections (keyed by section id, or by section
 * title for worksheets that predate the sections list). */
export function pickCopiedFields(
  source: WorksheetDefinition,
  value: Record<string, unknown>,
): WorksheetField[] {
  const strings = (v: unknown) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string")
      : [];
  const fieldIds = strings(value.fieldIds),
    sectionKeys = strings(value.sectionKeys);
  if (!fieldIds.length && !sectionKeys.length) return [...source.fields];
  const picked = new Set(fieldIds);
  for (const f of source.fields)
    if (sectionKeys.includes(f.sectionId ?? f.section)) picked.add(f.id);
  return source.fields.filter((f) => picked.has(f.id));
}

/** Append fields taken from another worksheet to a definition.
 * Sections unite by title (a section list is adopted when either side
 * has one, converting section-less fields by their title). Field ids
 * are preserved only when asked and free; collisions always remap to
 * fresh ids. Returns the id mapping for answer carry-over. */
export function appendWorksheetFields(
  target: WorksheetDefinition,
  source: WorksheetDefinition,
  fields: WorksheetField[],
  preserveIds: boolean,
): { definition: WorksheetDefinition; idMap: Map<string, string> } {
  const used = new Set(target.fields.map((f) => f.id));
  const fresh = () => {
    let id = crypto.randomUUID();
    while (used.has(id)) id = crypto.randomUUID();
    used.add(id);
    return id;
  };
  const sectioned = !!target.sections || !!source.sections;
  let sections: { id: string; title: string }[] | undefined;
  const byTitle = new Map<string, { id: string; title: string }>();
  if (sectioned) {
    sections = [...(target.sections ?? [])];
    for (const s of sections) byTitle.set(s.title, s);
  }
  const ensureSection = (title: string, sourceId?: string) => {
    const existing = byTitle.get(title);
    if (existing) return existing;
    const section = {
      id:
        sourceId && !sections!.some((s) => s.id === sourceId)
          ? sourceId
          : crypto.randomUUID(),
      title,
    };
    sections!.push(section);
    byTitle.set(title, section);
    return section;
  };
  const targetFields = target.fields.map((f) =>
    sectioned && !target.sections
      ? { ...f, sectionId: ensureSection(f.section).id }
      : f,
  );
  const idMap = new Map<string, string>();
  const appended = fields.map((f) => {
    const id =
      preserveIds && !used.has(f.id) ? (used.add(f.id), f.id) : fresh();
    idMap.set(f.id, id);
    const copy: WorksheetField = {
      ...f,
      options: [...f.options],
      ...(f.radar
        ? {
            radar: {
              ...f.radar,
              axes: [...f.radar.axes],
              series: [...f.radar.series],
            },
          }
        : {}),
      id,
    };
    if (sectioned) copy.sectionId = ensureSection(f.section, f.sectionId).id;
    else delete copy.sectionId;
    return copy;
  });
  return {
    definition: parseWorksheet({
      ...target,
      ...(sections ? { sections } : {}),
      fields: [...targetFields, ...appended],
    }),
    idMap,
  };
}
/**
 * 回答の送信時に、項目の編集（形式変更・選択肢の削減）を経た値を受け付ける
 * ための下ごしらえ。形が現在の形式と合わない値は未回答の形に置き、選択式では
 * 範囲外の番号（消えた選択肢の -1 を含む）と重複を取り除く。形の合う値や
 * 壊れた値（文字列が入った選択など）はそのまま通し、厳密な検証
 * （parseWorksheetValues）に委ねる。
 */
function tolerateEditedValues(
  sheet: WorksheetDefinition,
  input: unknown,
): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return input;
  const v = { ...(input as Record<string, unknown>) };
  for (const f of sheet.fields) {
    if (!Object.hasOwn(v, f.id)) continue;
    const x = v[f.id];
    if (
      f.kind === "single" ||
      f.kind === "multiple" ||
      f.kind === "order"
    ) {
      if (
        Array.isArray(x) &&
        x.every((i) => typeof i === "number" && Number.isInteger(i))
      )
        v[f.id] = [
          ...new Set(x.filter((i) => i >= 0 && i < f.options.length)),
        ];
      else if (!Array.isArray(x)) v[f.id] = [];
    } else if (f.kind === "text") {
      if (typeof x !== "string") v[f.id] = "";
    } else if (f.kind === "radar") {
      if (!Array.isArray(x)) v[f.id] = [];
    } else if (
      (f.kind === "drawing" || f.kind === "free") &&
      typeof x !== "string" &&
      (typeof x !== "object" || x === null || Array.isArray(x))
    )
      v[f.id] = "";
  }
  return v;
}

export function worksheetCommand(
  sql: HistorySQL,
  deck: string,
  actor: string,
  host: boolean,
  action: string,
  id: string | undefined,
  value: Record<string, unknown>,
) {
  check(
    value && typeof value === "object" && !Array.isArray(value),
    "入力内容を確認してください。",
  );
  if (action === "create") {
    check(host, "作成できるのはホストだけです。", 403);
    check(
      [...sql("SELECT COUNT(*) AS n FROM worksheets WHERE deck=?", deck)][0].n <
        30,
      "ワークシートは1作品30件までです。",
      413,
    );
    const definition = parseWorksheet(value);
    sql(
      "INSERT INTO worksheets VALUES(?,?,?,?,?)",
      crypto.randomUUID(),
      deck,
      JSON.stringify(definition),
      "draft",
      Date.now(),
    );
    return;
  }
  const row = [
    ...sql("SELECT * FROM worksheets WHERE deck=? AND id=?", deck, id ?? ""),
  ][0];
  check(row, "ワークシートが見つかりません。", 404);
  if (action === "answer") {
    check(
      row.status === "open",
      "このワークシートは入力を受け付けていません。",
      409,
    );
    const definition = JSON.parse(row.definition) as WorksheetDefinition;
    const incoming = parseWorksheetValues(
      definition,
      tolerateEditedValues(definition, value.values),
    );
    const existing = [
      ...sql(
        "SELECT value FROM worksheet_answers WHERE worksheet=? AND author=?",
        row.id,
        actor,
      ),
    ][0];
    const values =
      value.patch === true
        ? {
            ...(existing
              ? JSON.parse(existing.value)
              : parseWorksheetValues(definition, {})),
            ...Object.fromEntries(
              Object.keys(value.values as object).map((k) => [k, incoming[k]]),
            ),
          }
        : incoming;
    check(
      JSON.stringify(values).length <= 1_500_000,
      "ワークシートの回答容量が上限を超えています。",
      413,
    );
    const prior = [
      ...sql(
        "SELECT author FROM worksheet_answers WHERE worksheet=? AND author=?",
        row.id,
        actor,
      ),
    ][0];
    check(
      prior ||
        [
          ...sql(
            "SELECT COUNT(*) AS n FROM worksheet_answers WHERE worksheet=?",
            row.id,
          ),
        ][0].n < 500,
      "回答は500人までです。",
      413,
    );
    sql(
      "INSERT INTO worksheet_answers VALUES(?,?,?,?) ON CONFLICT(worksheet,author) DO UPDATE SET value=excluded.value,updated=excluded.updated",
      row.id,
      actor,
      JSON.stringify(values),
      Date.now(),
    );
    return;
  }
  check(host, "管理できるのはホストだけです。", 403);
  if (action === "edit") {
    const current = parseWorksheet(JSON.parse(row.definition));
    const expected = parseWorksheet(value.expected);
    check(
      JSON.stringify(current) === JSON.stringify(expected),
      "他の画面で内容が変更されました。最新の内容を読み込んでから編集してください。",
      409,
    );
    const next = parseWorksheet(value.definition);
    check(
      current.fields.every((f) => {
        const updated = next.fields.find((field) => field.id === f.id);
        if (!updated) return true; // 項目の削除は下で回答ごと消す
        return (
          // 回答形式の変更と選択肢の削減は許可する（ODN 判断 2026-12-02）。
          // 理由欄は形式が同じときだけ外せない（形式が変われば理由欄自体が持てない）。
          (f.kind !== updated.kind || !f.reason || !!updated.reason) &&
          // レーダーの形は、変更前後ともレーダーのときだけ保つ。
          (f.kind !== "radar" ||
            updated.kind !== "radar" ||
            (f.radar!.axes.length === updated.radar!.axes.length &&
              f.radar!.series.length === updated.radar!.series.length &&
              f.radar!.min === updated.radar!.min &&
              f.radar!.max === updated.radar!.max))
        );
      }),
      "既存の回答を保つため、理由欄を外したりレーダーチャートの形を変えたりはできません。",
    );
    sql(
      "UPDATE worksheets SET definition=? WHERE id=? AND deck=?",
      JSON.stringify(next),
      row.id,
      deck,
    );
    const removedIds = current.fields
      .filter((f) => !next.fields.some((field) => field.id === f.id))
      .map((f) => f.id);
    // 選択式の回答は「何番目の選択肢か」で保存されている。選択肢の編集に
    // 合わせて、文言が同じ選択肢を追いかけて番号を付け替える（ODN 判断
    // 2026-12-02 の方式A）。文言が消えた選択肢への回答は -1 にし、表示側で
    // 「（削除された選択肢）」と出す。同じ位置に残った文言違いは、書き換え
    // （名称変更）とみなしてその位置を引き継ぐ。
    const CHOICE_KINDS = ["single", "multiple", "order"];
    const remaps = new Map<string, number[]>();
    for (const f of current.fields) {
      const updated = next.fields.find((field) => field.id === f.id);
      if (!updated) continue;
      if (!CHOICE_KINDS.includes(f.kind) || !CHOICE_KINDS.includes(updated.kind))
        continue;
      if (f.options.join("\n") === updated.options.join("\n")) continue;
      const claimed = new Set<number>();
      const map = f.options.map((text) => {
        const at = updated.options.indexOf(text);
        if (at >= 0) claimed.add(at);
        return at;
      });
      f.options.forEach((_, i) => {
        if (map[i] < 0 && i < updated.options.length && !claimed.has(i)) {
          map[i] = i;
          claimed.add(i);
        }
      });
      if (map.some((to, i) => to !== i)) remaps.set(f.id, map);
    }
    if (removedIds.length || remaps.size) {
      const keys = removedIds.flatMap((id) => [id, worksheetReasonKey(id)]);
      for (const answer of sql(
        "SELECT author,value FROM worksheet_answers WHERE worksheet=?",
        row.id,
      )) {
        let values: Record<string, unknown>;
        try {
          values = JSON.parse(answer.value) as Record<string, unknown>;
        } catch {
          continue;
        }
        let touched = false;
        if (keys.some((key) => key in values)) {
          for (const key of keys) delete values[key];
          touched = true;
        }
        for (const [fieldId, map] of remaps) {
          const value = values[fieldId];
          if (!Array.isArray(value)) continue;
          const mapped = value.map((i) =>
            typeof i === "number" && Number.isInteger(i) && i >= 0 && i < map.length
              ? map[i]
              : i,
          );
          if (mapped.some((v, i) => v !== value[i])) {
            values[fieldId] = mapped;
            touched = true;
          }
        }
        if (!touched) continue;
        sql(
          "UPDATE worksheet_answers SET value=? WHERE worksheet=? AND author=?",
          JSON.stringify(values),
          row.id,
          answer.author,
        );
      }
    }
  } else if (action === "field") {
    const definition = JSON.parse(row.definition) as WorksheetDefinition;
    let field = (value as { field: WorksheetField }).field;
    if (definition.sections && field && !field.sectionId) {
      let section = definition.sections.at(-1);
      if (!section || section.title !== field.section) {
        section = { id: crypto.randomUUID(), title: field.section };
        definition.sections = [...definition.sections, section];
      }
      field = { ...field, sectionId: section.id };
    }
    const next = parseWorksheet({
      ...definition,
      fields: [...definition.fields, field],
    });
    sql(
      "UPDATE worksheets SET definition=? WHERE id=?",
      JSON.stringify(next),
      row.id,
    );
  } else if (action === "copy" || action === "merge") {
    const sourceRow = [
      ...sql(
        "SELECT * FROM worksheets WHERE deck=? AND id=?",
        deck,
        typeof value.sourceId === "string" ? value.sourceId : "",
      ),
    ][0];
    check(sourceRow, "元のワークシートが見つかりません。", 404);
    check(
      sourceRow.id !== row.id,
      action === "merge"
        ? "同じワークシートは統合できません。"
        : "同じワークシートからは追加できません。",
    );
    const target = parseWorksheet(JSON.parse(row.definition));
    const source = parseWorksheet(JSON.parse(sourceRow.definition));
    const picked =
      action === "merge"
        ? [...source.fields]
        : pickCopiedFields(source, value);
    check(picked.length, "追加する項目を選んでください。");
    const { definition, idMap } = appendWorksheetFields(
      target,
      source,
      picked,
      action === "merge",
    );
    if (action === "copy") {
      sql(
        "UPDATE worksheets SET definition=? WHERE id=?",
        JSON.stringify(definition),
        row.id,
      );
      return;
    }
    // Merge: carry every source answer into the target (field ids
    // remapped where they collided), then remove the source sheet.
    const sourceAnswers = [
      ...sql(
        "SELECT author,value,updated FROM worksheet_answers WHERE worksheet=?",
        sourceRow.id,
      ),
    ];
    const targetAnswers = new Map(
      [
        ...sql(
          "SELECT author,value,updated FROM worksheet_answers WHERE worksheet=?",
          row.id,
        ),
      ].map((a) => [a.author as string, a]),
    );
    check(
      new Set([...targetAnswers.keys(), ...sourceAnswers.map((a) => a.author)])
        .size <= 500,
      "回答は500人までです。",
      413,
    );
    sql(
      "UPDATE worksheets SET definition=? WHERE id=?",
      JSON.stringify(definition),
      row.id,
    );
    const remap = (values: WorksheetValues): WorksheetValues => {
      const out: WorksheetValues = {};
      for (const [key, v] of Object.entries(values)) {
        const reason = key.endsWith(":reason");
        const base = reason ? key.slice(0, -7) : key;
        const mapped = idMap.get(base);
        out[mapped ? (reason ? `${mapped}:reason` : mapped) : key] = v;
      }
      return out;
    };
    for (const a of sourceAnswers) {
      const carried = remap(JSON.parse(a.value as string));
      const existing = targetAnswers.get(a.author as string);
      if (existing) {
        const merged = {
          ...(JSON.parse(existing.value as string) as WorksheetValues),
          ...carried,
        };
        check(
          JSON.stringify(merged).length <= 1_500_000,
          "ワークシートの回答容量が上限を超えています。",
          413,
        );
        sql(
          "UPDATE worksheet_answers SET value=?,updated=? WHERE worksheet=? AND author=?",
          JSON.stringify(merged),
          Math.max(existing.updated as number, a.updated as number),
          row.id,
          a.author,
        );
      } else {
        sql(
          "INSERT INTO worksheet_answers VALUES(?,?,?,?)",
          row.id,
          a.author,
          JSON.stringify(carried),
          a.updated,
        );
      }
    }
    sql("DELETE FROM worksheets WHERE id=?", sourceRow.id);
  } else if (action === "status") {
    check(
      ["open", "closed"].includes(String(value.status)),
      "受付状態を確認してください。",
    );
    sql(
      "UPDATE worksheets SET status=? WHERE id=?",
      value.status as string,
      row.id,
    );
  } else if (action === "delete")
    sql("DELETE FROM worksheets WHERE id=?", row.id);
  else throw new SurveyError(404, "操作が見つかりません。");
}
