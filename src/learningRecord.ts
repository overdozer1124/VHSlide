import type { HistorySQL } from "./historyStore.ts";
import type { Deck } from "./model.ts";
import { parseThinkingDefinition } from "./thinkingTools.ts";
import type {
  ThinkingDefinition,
  ThinkingPointValue,
} from "./thinkingTools.ts";
import { worksheetReasonKey } from "./worksheets.ts";
import type { WorksheetDefinition } from "./worksheets.ts";
import { extractRubrics, itemRows } from "./rubric.ts";
import type { Rubric } from "./rubric.ts";
import { accountOrderFor } from "./accountOrder.ts";

/** Stage 3a: the learning record — one student's answers across a
 * whole deck (worksheets, surveys and thinking tools), ordered by
 * their place on the map (sheet → row → column). Read-only: no new
 * tables. The host reads everyone's record; a student reads only
 * their own, and the "own" side is always keyed by the signed-in
 * actor, never by a client-supplied id.
 *
 * Group tools appear in a student's record as the work of the
 * board(s) they actually wrote on (labelled with that group's
 * name) — membership changes over time, authorship does not. A
 * student who wrote nothing on a group tool still sees their
 * current group's board, marked as such. Class tools contribute
 * the points and cards that student authored inside the shared
 * chart. */

export type RecordPlacement = {
  slideId: string;
  sheetName: string;
  rowLabel: string;
  slideTitle: string;
};

export type RecordEntry = {
  kind: "worksheet" | "survey" | "thinking";
  refId: string;
  title: string;
  placement?: RecordPlacement;
  /** The rubric table found on a slide in this entry's map row
   * (or the deck's only rubric), for evaluation exports. */
  rubric?: Rubric;
  updated: number;
  /** Worksheet: one item per field of the definition. */
  fields?: {
    id: string;
    label: string;
    kind: string;
    options: string[];
    value: unknown;
    reason?: string;
  }[];
  /** Survey. */
  question?: string;
  surveyKind?: string;
  options?: string[];
  choices?: number[];
  text?: string;
  /** Thinking tools. */
  template?: string;
  unit?: string;
  groupName?: string;
  /** Group entry filled from the student's current group only
   * (they wrote nothing on this tool themselves). */
  groupCurrent?: boolean;
  nameA?: string;
  nameB?: string;
  scenes?: { id: string; label: string; value: ThinkingPointValue; reason: string }[];
  zones?: { id: string; label: string; cards: { text: string; color: string }[] }[];
  /** Personal webbing (flow): the nodes in tree order, depth from
   * the centre (the tool's title, which is not itself a node). */
  nodes?: { text: string; depth: number }[];
  /** Thinking tools: the parsed definition, so the print report can
   * draw the chart (board art, axis ends, line labels) instead of
   * reducing the answer to text. */
  definition?: ThinkingDefinition;
  /** Webbing: the student's nodes with their layout, so the print
   * report can draw the webbing itself. */
  webNodes?: {
    id: string;
    parent: string | null;
    text: string;
    x: number;
    y: number;
  }[];
};

export type StudentRecord = {
  userId: string;
  name: string;
  answered: number;
  total: number;
  entries: RecordEntry[];
};

/** Stage 3c: the answer-status matrix — students × map rows
 * （時間）. A column is one map row that holds at least one placed,
 * non-draft item; a cell counts how many of that row's items the
 * student answered and names the slide a click should open (the
 * student's own answered item's slide, else the row's first). */
export type RecordMatrixColumn = {
  key: string;
  sheetName: string;
  rowLabel: string;
  slideTitle: string;
  slideId: string;
  total: number;
};

export type RecordMatrix = {
  columns: RecordMatrixColumn[];
  rows: {
    userId: string;
    name: string;
    /** `answered` counts distinct items the student answered
     * themselves; `group` counts distinct items covered only by
     * their current group's work (never added to `answered`). */
    cells: { answered: number; group: number; slideId: string }[];
  }[];
};

type PlacementInfo = {
  placement: RecordPlacement;
  order: number;
  sheetId: string;
  y: number;
};

function placements(deck: Deck, deckId: string): Map<string, PlacementInfo> {
  const sheets = deck.sheets?.length
    ? deck.sheets
    : [{ id: "main", name: "" }];
  const sheetOrder = new Map(sheets.map((s, i) => [s.id, i]));
  const sheetById = new Map(sheets.map((s) => [s.id, s]));
  const ordered = [...deck.slides].sort(
    (a, b) =>
      (sheetOrder.get(a.sheetId ?? "main") ?? 0) -
        (sheetOrder.get(b.sheetId ?? "main") ?? 0) ||
      a.y - b.y ||
      a.x - b.x,
  );
  const map = new Map<string, PlacementInfo>();
  ordered.forEach((slide, idx) => {
    const sheet = sheetById.get(slide.sheetId ?? "main");
    const info: RecordPlacement = {
      slideId: slide.id,
      sheetName: sheet?.name ?? "",
      rowLabel: sheet?.rowLabels?.[slide.y] ?? "",
      slideTitle: slide.title ?? "",
    };
    const full: PlacementInfo = {
      placement: info,
      order: idx,
      sheetId: slide.sheetId ?? "main",
      y: slide.y,
    };
    for (const el of slide.elements) {
      if (el.worksheet?.deckId === deckId)
        map.set(`worksheet:${el.worksheet.worksheetId}`, full);
      if (el.survey?.deckId === deckId)
        map.set(`survey:${el.survey.surveyId}`, full);
      if (el.thinking?.deckId === deckId)
        map.set(`thinking:${el.thinking.toolId}`, full);
    }
  });
  return map;
}

function parseJson<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    return fallback;
  }
}

function buildRecords(
  sql: HistorySQL,
  deck: Deck,
  deckId: string,
  userIds: string[],
): { records: StudentRecord[]; matrix: RecordMatrix } {
  const place = placements(deck, deckId);
  // Matrix columns: one per map row holding at least one placed
  // item, in map order. Totals count non-draft items only (filled
  // in below, where each source's status is known).
  const columnByKey = new Map<
    string,
    RecordMatrixColumn & { order: number }
  >();
  const columnOfItem = new Map<string, string>();
  for (const [itemKey, info] of place) {
    const key = `${info.sheetId}:${info.y}`;
    columnOfItem.set(itemKey, key);
    const existing = columnByKey.get(key);
    if (!existing || info.order < existing.order)
      columnByKey.set(key, {
        key,
        sheetName: info.placement.sheetName,
        rowLabel: info.placement.rowLabel,
        slideTitle: info.placement.slideTitle,
        slideId: info.placement.slideId,
        total: 0,
        order: info.order,
      });
  }
  const countItem = (kind: string, row: Record<string, unknown>) => {
    if (row.status === "draft") return;
    const key = columnOfItem.get(`${kind}:${String(row.id)}`);
    const column = key ? columnByKey.get(key) : undefined;
    if (column) column.total += 1;
  };
  // Per-student answered items per column, as sets of item keys:
  // a group tool yields one record entry per board the student
  // wrote on, but the matrix counts each item once. Entries the
  // student did not write (their current group's board, marked
  // groupCurrent in the timeline) collect separately and never
  // count as the student's own answers. The cell's slide is the
  // student's earliest covered item in that row.
  const cellMap = new Map<
    string,
    Map<
      string,
      {
        own: Set<string>;
        group: Set<string>;
        slideId: string;
        order: number;
      }
    >
  >();
  const nameOf = (id: string): string =>
    [...sql("SELECT name FROM users WHERE id=?", id)][0]?.name || "名前未登録";
  const groupOf = new Map<string, { id: string; name: string }>();
  for (const uid of userIds) {
    const row = [
      ...sql(
        "SELECT m.grp AS id, g.name AS name FROM deck_group_members m JOIN deck_groups g ON g.id=m.grp WHERE m.deck=? AND m.user=?",
        deckId,
        uid,
      ),
    ][0];
    if (row) groupOf.set(uid, { id: String(row.id), name: String(row.name) });
  }

  const worksheets = [...sql("SELECT * FROM worksheets WHERE deck=? ORDER BY created,id", deckId)];
  const surveys = [...sql("SELECT * FROM surveys WHERE deck=? ORDER BY created,id", deckId)];
  const tools = [...sql("SELECT * FROM thinking_tools WHERE deck=? ORDER BY created,id", deckId)];
  const total =
    worksheets.filter((r) => r.status !== "draft").length +
    surveys.filter((r) => r.status !== "draft").length +
    tools.filter((r) => r.status !== "draft").length;
  for (const row of worksheets) countItem("worksheet", row);
  for (const row of surveys) countItem("survey", row);
  for (const row of tools) countItem("thinking", row);

  const byUser = new Map<string, { entry: RecordEntry; order: number; created: number }[]>();
  for (const uid of userIds) byUser.set(uid, []);
  const push = (uid: string, entry: RecordEntry, created: number) => {
    const info = place.get(`${entry.kind}:${entry.refId}`);
    if (info) entry.placement = info.placement;
    byUser.get(uid)?.push({ entry, order: info?.order ?? Number.MAX_SAFE_INTEGER, created });
    if (info) {
      const itemKey = `${entry.kind}:${entry.refId}`;
      const columnKey = columnOfItem.get(itemKey);
      if (columnKey) {
        let cells = cellMap.get(uid);
        if (!cells) cellMap.set(uid, (cells = new Map()));
        const cell = cells.get(columnKey) ?? {
          own: new Set<string>(),
          group: new Set<string>(),
          slideId: info.placement.slideId,
          order: info.order,
        };
        (entry.groupCurrent ? cell.group : cell.own).add(itemKey);
        if (info.order < cell.order) {
          cell.order = info.order;
          cell.slideId = info.placement.slideId;
        }
        cells.set(columnKey, cell);
      }
    }
  };

  for (const row of worksheets) {
    if (row.status === "draft") continue;
    const definition = parseJson<WorksheetDefinition>(row.definition, {
      title: "",
      description: "",
      fields: [],
    } as WorksheetDefinition);
    const answers = new Map(
      [...sql("SELECT author, value, updated FROM worksheet_answers WHERE worksheet=?", row.id)].map(
        (a) => [String(a.author), a],
      ),
    );
    for (const uid of userIds) {
      const answer = answers.get(uid);
      if (!answer) continue;
      const values = parseJson<Record<string, unknown>>(answer.value, {});
      push(
        uid,
        {
          kind: "worksheet",
          refId: String(row.id),
          title: definition.title || "ワークシート",
          updated: Number(answer.updated) || 0,
          fields: (definition.fields ?? []).map((f) => ({
            id: f.id,
            label: f.label,
            kind: f.kind,
            options: f.options ?? [],
            value: values[f.id] ?? null,
            ...(f.reason
              ? { reason: String(values[worksheetReasonKey(f.id)] ?? "") }
              : {}),
          })),
        },
        Number(row.created) || 0,
      );
    }
  }

  for (const row of surveys) {
    if (row.status === "draft") continue;
    const options = parseJson<string[]>(row.options, []);
    const answers = new Map(
      [...sql("SELECT author, value, updated FROM survey_answers WHERE survey=?", row.id)].map(
        (a) => [String(a.author), a],
      ),
    );
    for (const uid of userIds) {
      const answer = answers.get(uid);
      if (!answer) continue;
      const value = parseJson<{ choices?: number[]; text?: string }>(answer.value, {});
      push(
        uid,
        {
          kind: "survey",
          refId: String(row.id),
          title: String(row.question ?? ""),
          question: String(row.question ?? ""),
          surveyKind: String(row.kind ?? ""),
          options,
          choices: value.choices ?? [],
          text: value.text ?? "",
          updated: Number(answer.updated) || 0,
        },
        Number(row.created) || 0,
      );
    }
  }

  const groupNames = new Map(
    [...sql("SELECT id, name FROM deck_groups WHERE deck=?", deckId)].map((g) => [
      String(g.id),
      String(g.name),
    ]),
  );

  for (const row of tools) {
    if (row.status === "draft") continue;
    let parsed: ReturnType<typeof parseThinkingDefinition>;
    try {
      parsed = parseThinkingDefinition(
        String(row.template),
        parseJson(row.definition, {}),
      );
    } catch {
      continue;
    }
    const { template, definition } = parsed;
    const unit = String(row.unit);
    const points = [...sql("SELECT owner, scene, value, reason, author FROM thinking_points WHERE tool=?", row.id)];
    const cards = [...sql("SELECT owner, zone, text, color, author FROM thinking_cards WHERE tool=? ORDER BY sort, created", row.id)];
    const nodes = [...sql("SELECT id, owner, parent, text, x, y, author FROM thinking_nodes WHERE tool=? ORDER BY created", row.id)];
    const isBoard = (definition.zones ?? []).length > 0;
    const isFlow = template === "webbing";
    const buildEntry = (
      uid: string,
      keep: (owner: string, author: string) => boolean,
      extra: Partial<RecordEntry>,
    ): void => {
      const entry: RecordEntry = {
        kind: "thinking",
        refId: String(row.id),
        title: definition.title || "思考ツール",
        template,
        unit,
        definition,
        nameA: definition.nameA,
        nameB: definition.nameB,
        updated: 0,
        ...extra,
      };
      if (isFlow) {
        const own = nodes.filter((n) => keep(String(n.owner), String(n.author)));
        if (!own.length) return;
        const kept = new Map(own.map((n) => [String(n.id), n]));
        const children = new Map<string, typeof own>();
        const roots: typeof own = [];
        for (const n of own) {
          const parent = n.parent == null ? "" : String(n.parent);
          if (parent && kept.has(parent)) {
            const list = children.get(parent) ?? [];
            list.push(n);
            children.set(parent, list);
          } else roots.push(n);
        }
        const flat: { text: string; depth: number }[] = [];
        const walk = (n: (typeof own)[number], depth: number): void => {
          flat.push({ text: String(n.text), depth });
          for (const child of children.get(String(n.id)) ?? [])
            walk(child, depth + 1);
        };
        for (const root of roots) walk(root, 0);
        entry.nodes = flat;
        entry.webNodes = own.map((n) => ({
          id: String(n.id),
          parent: n.parent == null ? null : String(n.parent),
          text: String(n.text),
          x: Number(n.x ?? 0.5),
          y: Number(n.y ?? 0.5),
        }));
      } else if (isBoard) {
        const own = cards.filter((c) => keep(String(c.owner), String(c.author)));
        if (!own.length) return;
        entry.zones = (definition.zones ?? []).map((z) => ({
          id: z.id,
          label: z.label,
          cards: own
            .filter((c) => String(c.zone) === z.id)
            .map((c) => ({ text: String(c.text), color: String(c.color ?? "") })),
        }));
      } else {
        const own = points.filter((p) => keep(String(p.owner), String(p.author)));
        if (!own.length) return;
        if (template === "curve") {
          // Curve points are keyed "sceneId:lineId": the timeline
          // lists one row per scene × line (design review 🔴1).
          const lines = definition.lines ?? [];
          entry.scenes = (definition.scenes ?? []).flatMap((s) =>
            lines.map((l) => {
              const key = `${s.id}:${l.id}`;
              const point = own.find((p) => String(p.scene) === key);
              const label =
                lines.length > 1 ? `${s.label}（${l.label}）` : s.label;
              return point
                ? {
                    id: key,
                    label,
                    value: parseJson<ThinkingPointValue>(point.value, {}),
                    reason: String(point.reason ?? ""),
                  }
                : { id: key, label, value: {}, reason: "" };
            }),
          );
        } else {
          entry.scenes = (definition.scenes ?? []).map((s) => {
            const point = own.find((p) => String(p.scene) === s.id);
            return point
              ? {
                  id: s.id,
                  label: s.label,
                  value: parseJson<ThinkingPointValue>(point.value, {}),
                  reason: String(point.reason ?? ""),
                }
              : { id: s.id, label: s.label, value: {}, reason: "" };
          });
        }
      }
      push(uid, entry, Number(row.created) || 0);
    };
    for (const uid of userIds) {
      if (unit === "group") {
        // The boards in this student's record are the ones they
        // actually wrote on (a point or card with their name on it).
        // Membership changes over time; authorship does not.
        const authored: string[] = [];
        for (const r of [...points, ...cards, ...nodes]) {
          const owner = String(r.owner);
          if (String(r.author) === uid && !authored.includes(owner))
            authored.push(owner);
        }
        const boards = authored.map((owner) => ({ owner, current: false }));
        if (!boards.length) {
          // Nothing written by this student: fall back to their
          // current group's board, marked as the current group.
          const group = groupOf.get(uid);
          const hasBoard =
            !!group &&
            (points.some((p) => String(p.owner) === group.id) ||
              cards.some((c) => String(c.owner) === group.id) ||
              nodes.some((n) => String(n.owner) === group.id));
          if (group && hasBoard) boards.push({ owner: group.id, current: true });
        }
        for (const b of boards) {
          buildEntry(uid, (owner) => owner === b.owner, {
            groupName: groupNames.get(b.owner) ?? "班",
            ...(b.current ? { groupCurrent: true } : {}),
          });
        }
      } else {
        buildEntry(
          uid,
          (owner, author) =>
            unit === "individual" ? owner === uid : author === uid,
          {},
        );
      }
    }
  }

  const rubrics = extractRubrics(deck);
  const rows = itemRows(deck, deckId);
  // Students follow the class account order (recipients' rank,
  // then member registration), as in the response gallery — not
  // the raw id order recordUserIds collects in.
  const orderedIds = [...userIds].sort(accountOrderFor(sql, deckId));
  const records = orderedIds.map((uid) => {
    const list = (byUser.get(uid) ?? []).sort(
      (a, b) => a.order - b.order || a.created - b.created,
    );
    return {
      userId: uid,
      name: nameOf(uid),
      answered: list.length,
      total,
      entries: list.map((x) => {
        const rowKey = rows.get(`${x.entry.kind}:${x.entry.refId}`);
        const rubric =
          (rowKey ? rubrics.byRow.get(rowKey) : undefined) ??
          rubrics.fallback;
        return rubric ? { ...x.entry, rubric } : x.entry;
      }),
    };
  });
  const columns = [...columnByKey.values()]
    .filter((c) => c.total > 0)
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...column }) => column);
  const matrix: RecordMatrix = {
    columns,
    rows: records.map((record) => ({
      userId: record.userId,
      name: record.name,
      cells: columns.map((column) => {
        const cell = cellMap.get(record.userId)?.get(column.key);
        const own = cell?.own.size ?? 0;
        const groupOnly = cell
          ? [...cell.group].filter((key) => !cell.own.has(key)).length
          : 0;
        return {
          answered: own,
          group: groupOnly,
          slideId: cell?.slideId ?? column.slideId,
        };
      }),
    })),
  };
  return { records, matrix };
}

function recordUserIds(
  sql: HistorySQL,
  deckId: string,
  ownerId: string,
  filterUser?: string,
): string[] {
  const ids = new Set<string>();
  for (const row of sql("SELECT user_id FROM members WHERE deck=?", deckId))
    ids.add(String(row.user_id));
  for (const row of sql(
    "SELECT a.author AS author FROM worksheet_answers a JOIN worksheets w ON w.id=a.worksheet WHERE w.deck=? UNION SELECT a.author FROM survey_answers a JOIN surveys s ON s.id=a.survey WHERE s.deck=? UNION SELECT p.author FROM thinking_points p JOIN thinking_tools t ON t.id=p.tool WHERE t.deck=? UNION SELECT c.author FROM thinking_cards c JOIN thinking_tools t ON t.id=c.tool WHERE t.deck=? UNION SELECT n.author FROM thinking_nodes n JOIN thinking_tools t ON t.id=n.tool WHERE t.deck=?",
    deckId,
    deckId,
    deckId,
    deckId,
    deckId,
  ))
    ids.add(String(row.author));
  ids.delete(ownerId);
  const list = [...ids].sort();
  return filterUser ? list.filter((id) => id === filterUser) : list;
}

/** Host view: every student's record. Students are the deck's
 * members plus anyone who has answered, minus the owner. `filterUser`
 * narrows the result to one student. */
export function learningRecord(
  sql: HistorySQL,
  deck: Deck,
  deckId: string,
  ownerId: string,
  filterUser?: string,
): StudentRecord[] {
  return buildRecords(
    sql,
    deck,
    deckId,
    recordUserIds(sql, deckId, ownerId, filterUser),
  ).records;
}

/** Host view: the answer-status matrix for the same students. */
export function learningRecordMatrix(
  sql: HistorySQL,
  deck: Deck,
  deckId: string,
  ownerId: string,
  filterUser?: string,
): RecordMatrix {
  return buildRecords(
    sql,
    deck,
    deckId,
    recordUserIds(sql, deckId, ownerId, filterUser),
  ).matrix;
}

/** Host view: records and matrix from a single aggregation pass. */
export function learningRecordFull(
  sql: HistorySQL,
  deck: Deck,
  deckId: string,
  ownerId: string,
  filterUser?: string,
): { students: StudentRecord[]; matrix: RecordMatrix } {
  const built = buildRecords(
    sql,
    deck,
    deckId,
    recordUserIds(sql, deckId, ownerId, filterUser),
  );
  return { students: built.records, matrix: built.matrix };
}

/** A student's own record. The actor comes from the caller's
 * session; nothing in the request can name another student. */
export function myLearningRecord(
  sql: HistorySQL,
  deck: Deck,
  deckId: string,
  actor: string,
): StudentRecord {
  return buildRecords(sql, deck, deckId, [actor]).records[0];
}
