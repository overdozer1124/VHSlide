import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./cloud";
import { csvCell } from "./surveyCsv";
import type {
  RecordEntry,
  RecordMatrix,
  StudentRecord,
} from "./learningRecord";
import type { ThinkingView } from "./thinkingTools";
import { ExpandedChart, valueText } from "./ThinkingResults";
import { drawingFlatSrc } from "./drawingScene";
import { splitCurveKey } from "./thinkingTools";
import type { ThinkingCard, ThinkingNode } from "./thinkingTools";
import { curveLineColor } from "./SlideThinking";
import { rubricText } from "./rubric";

/** Stage 3a: the learning-record screen. The host picks a student
 * and sees every answer that student gave in this deck, ordered by
 * its place on the map; a student sees only their own record (the
 * server keys it by the signed-in account). */

function fieldText(field: NonNullable<RecordEntry["fields"]>[number]): string {
  const v = field.value;
  if (v === null || v === undefined || v === "") return "（未入力）";
  if (field.kind === "drawing") return "（描いた絵）";
  if (Array.isArray(v)) {
    const parts = v
      .map((i) =>
        typeof i === "number" ? (field.options[i] ?? "") : String(i),
      )
      .filter(Boolean);
    return parts.length
      ? parts.join(field.kind === "order" ? " → " : "、")
      : "（未入力）";
  }
  if (typeof v === "boolean") return v ? "チェック済み" : "（未入力）";
  if (typeof v === "object")
    return Object.entries(v as Record<string, unknown>)
      .map(([k, val]) => `${k}：${String(val)}`)
      .join("、");
  return String(v);
}

function surveyText(entry: RecordEntry): string {
  if (entry.surveyKind === "text") return entry.text || "（未入力）";
  const parts = (entry.choices ?? [])
    .map((i) => entry.options?.[i] ?? "")
    .filter(Boolean);
  return parts.length ? parts.join("、") : "（未入力）";
}

function EntryView({ entry }: { entry: RecordEntry }) {
  const kindLabel =
    entry.kind === "worksheet"
      ? "ワークシート"
      : entry.kind === "survey"
        ? "アンケート"
        : "思考ツール";
  return (
    <div className="record-entry">
      <div className="record-entry-head">
        <span className="record-kind">{kindLabel}</span>
        <span className="record-entry-title">{entry.title}</span>
        {entry.groupName && (
          <span className="record-group">
            {entry.groupName}の活動{entry.groupCurrent ? "（今の班）" : ""}
          </span>
        )}
        {entry.placement?.slideTitle &&
          entry.placement.slideTitle !== entry.title && (
            <span className="record-slide">
              スライド：{entry.placement.slideTitle}
            </span>
          )}
      </div>
      {entry.fields && (
        <dl className="record-fields">
          {entry.fields.map((f) => (
            <div key={f.id} className="record-field">
              <dt>{f.label}</dt>
              <dd>
                {fieldText(f)}
                {f.reason ? (
                  <span className="record-reason">理由：{f.reason}</span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {entry.kind === "survey" && (
        <p className="record-answer">{surveyText(entry)}</p>
      )}
      {entry.scenes && (
        <dl className="record-fields">
          {entry.scenes.map((s) => {
            const empty =
              s.value.x === undefined &&
              s.value.y === undefined &&
              s.value.v === undefined;
            return (
              <div key={s.id} className="record-field">
                <dt>{s.label}</dt>
                <dd>
                  {empty
                    ? "（まだ置いていない）"
                    : valueText(
                        {
                          template: entry.template,
                          definition: {
                            nameA: entry.nameA ?? "",
                            nameB: entry.nameB ?? "",
                          },
                        } as ThinkingView,
                        s.value,
                      )}
                  {s.reason ? (
                    <span className="record-reason">理由：{s.reason}</span>
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {entry.nodes && (
        <ul className="record-nodes">
          {entry.nodes.map((n, i) => (
            <li
              key={i}
              className="record-node"
              style={{ marginLeft: `${n.depth * 1.4}em` }}
            >
              {n.text}
            </li>
          ))}
        </ul>
      )}
      {entry.zones && (
        <div className="record-zones">
          {entry.zones.map((z) => (
            <div key={z.id} className="record-zone">
              <span className="record-zone-label">{z.label}</span>
              {z.cards.length === 0 ? (
                <span className="record-empty">（なし）</span>
              ) : (
                z.cards.map((c, i) => (
                  <span key={i} className={`record-card is-${c.color || "none"}`}>
                    {c.text}
                  </span>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


/** Print-only field value: drawing / free answers appear as the
 * flattened picture itself (photos placed on the canvas included),
 * not as a "(描いた絵）" placeholder. */
function PrintFieldValue({
  field,
}: {
  field: NonNullable<RecordEntry["fields"]>[number];
}) {
  if (
    (field.kind === "drawing" || field.kind === "free") &&
    typeof field.value === "string" &&
    field.value
  ) {
    const flat = drawingFlatSrc(field.value);
    if (flat)
      return (
        <img className="record-print-img" src={flat} alt="描いた絵や写真" />
      );
  }
  return <>{fieldText(field)}</>;
}

/** Print-only diagram for point-type thinking tools, drawn from the
 * student's own values: a 2-axis plot, a curve across the scenes, or
 * one gauge strip per scene. The exact values stay in the text rows
 * below the chart (PrintEntryView renders both). */
function PointChart({ entry }: { entry: RecordEntry }) {
  const def = entry.definition;
  const scenes = entry.scenes ?? [];
  if (!def) return null;
  if (entry.template === "axis2") {
    const placed = scenes.filter(
      (s) => s.value.x !== undefined && s.value.y !== undefined,
    );
    if (!placed.length) return null;
    return (
      <div className="record-point-chart">
        <svg
          viewBox="0 0 100 100"
          width="220"
          height="220"
          role="img"
          aria-label="2軸チャート"
        >
          <rect
            x="0.5"
            y="0.5"
            width="99"
            height="99"
            fill="none"
            stroke="#7a6a9a"
          />
          {placed.map((s) => (
            <g key={s.id}>
              <circle
                cx={s.value.x! * 100}
                cy={(1 - s.value.y!) * 100}
                r="2.4"
                fill="#5b4a8a"
              />
              <text
                x={s.value.x! * 100}
                y={Math.max(4, (1 - s.value.y!) * 100 - 4)}
                fontSize="4.5"
                textAnchor="middle"
                fill="#2e2440"
              >
                {s.label}
              </text>
            </g>
          ))}
        </svg>
        <div className="record-axis-ends" style={{ width: 220 }}>
          <span>{def.xMin}</span>
          <span>{def.xMax}</span>
        </div>
        <p className="record-axis-note">
          たて軸：{def.yMin}（下）〜{def.yMax}（上）
        </p>
      </div>
    );
  }
  if (entry.template === "curve") {
    const lines = def.lines ?? [];
    const order = new Map(def.scenes.map((s, i) => [s.id, i]));
    const byLine = new Map<string, { x: number; y: number }[]>();
    for (const s of scenes) {
      const parts = splitCurveKey(s.id);
      if (!parts || s.value.v === undefined) continue;
      const idx = order.get(parts.sceneId);
      if (idx === undefined) continue;
      const x =
        def.scenes.length <= 1 ? 50 : (idx / (def.scenes.length - 1)) * 100;
      const arr = byLine.get(parts.lineId) ?? [];
      arr.push({ x, y: (1 - s.value.v) * 100 });
      byLine.set(parts.lineId, arr);
    }
    if (!byLine.size) return null;
    return (
      <div className="record-point-chart">
        <svg
          viewBox="0 0 100 100"
          width="300"
          height="150"
          preserveAspectRatio="none"
          role="img"
          aria-label="場面ごとの曲線"
        >
          <rect
            x="0.5"
            y="0.5"
            width="99"
            height="99"
            fill="none"
            stroke="#7a6a9a"
          />
          {lines.map((l, i) => {
            const pts = byLine.get(l.id) ?? [];
            return (
              <g key={l.id}>
                {pts.length >= 2 && (
                  <polyline
                    points={pts.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                    fill="none"
                    stroke={curveLineColor(i)}
                    strokeWidth="1.2"
                  />
                )}
                {pts.map((pt, j) => (
                  <circle
                    key={j}
                    cx={pt.x}
                    cy={pt.y}
                    r="1.8"
                    fill={curveLineColor(i)}
                  />
                ))}
              </g>
            );
          })}
        </svg>
        <div className="record-axis-ends" style={{ width: 300 }}>
          {def.scenes.map((s) => (
            <span key={s.id}>{s.label}</span>
          ))}
        </div>
        <p className="record-axis-note">
          たて軸：{def.yMin}（下）〜{def.yMax}（上）
          {lines.length > 1 && `／線：${lines.map((l) => l.label).join("、")}`}
        </p>
      </div>
    );
  }
  const gauges = scenes.filter((s) => s.value.v !== undefined);
  if (!gauges.length) return null;
  const ratio = entry.template === "ratio";
  return (
    <div className="record-gauges">
      {gauges.map((s) => {
        const pct = ratio ? s.value.v! : s.value.v! * 100;
        return (
          <div key={s.id} className="record-gauge">
            <span className="record-gauge-label">{s.label}</span>
            <span className="record-gauge-track">
              {ratio ? (
                <span
                  className="record-gauge-fill"
                  style={{ width: `${pct}%` }}
                />
              ) : (
                <span
                  className="record-gauge-dot"
                  style={{ left: `${pct}%` }}
                />
              )}
            </span>
          </div>
        );
      })}
      <div className="record-gauge">
        <span className="record-gauge-label" />
        <span className="record-axis-ends" style={{ flex: 1 }}>
          <span>{ratio ? def.nameA : def.xMin}</span>
          <span>{ratio ? def.nameB : def.xMax}</span>
        </span>
      </div>
    </div>
  );
}

/** One entry in the print report. Board and webbing tools are drawn
 * as the chart itself (the same renderer as the results screen);
 * point tools get PointChart plus their text rows. */
function PrintEntryView({
  entry,
  ownerName,
}: {
  entry: RecordEntry;
  ownerName: string;
}) {
  const kindLabel =
    entry.kind === "worksheet"
      ? "ワークシート"
      : entry.kind === "survey"
        ? "アンケート"
        : "思考ツール";
  const isBoard = !!entry.zones;
  const isWebbing = entry.template === "webbing" && !!entry.webNodes?.length;
  const view = entry.definition
    ? ({
        template: entry.template,
        definition: entry.definition,
      } as ThinkingView)
    : null;
  const cards: ThinkingCard[] = (entry.zones ?? []).flatMap((z) =>
    z.cards.map((c, i) => ({
      id: `${z.id}:${i}`,
      owner: "",
      zone: z.id,
      text: c.text,
      color: c.color,
      x: 0,
      y: 0,
      sort: i,
      authorId: "",
      authorName: "",
      mine: false,
      created: i,
      updated: i,
    })),
  );
  const nodes: ThinkingNode[] = (entry.webNodes ?? []).map((n) => ({
    id: n.id,
    owner: "",
    parent: n.parent,
    text: n.text,
    x: n.x,
    y: n.y,
    authorId: "",
    authorName: "",
    mine: false,
    created: 0,
    updated: 0,
  }));
  const colorLabel = (color: string) =>
    entry.definition?.cardColors.find((c) => c.color === color)?.label ?? "";
  return (
    <div className="record-entry">
      <div className="record-entry-head">
        <span className="record-kind">{kindLabel}</span>
        <span className="record-entry-title">{entry.title}</span>
        {entry.groupName && (
          <span className="record-group">
            {entry.groupName}の活動{entry.groupCurrent ? "（今の班）" : ""}
          </span>
        )}
        {entry.placement?.slideTitle &&
          entry.placement.slideTitle !== entry.title && (
            <span className="record-slide">
              スライド：{entry.placement.slideTitle}
            </span>
          )}
      </div>
      {entry.fields && (
        <dl className="record-fields">
          {entry.fields.map((f) => (
            <div key={f.id} className="record-field">
              <dt>{f.label}</dt>
              <dd>
                <PrintFieldValue field={f} />
                {f.reason ? (
                  <span className="record-reason">理由：{f.reason}</span>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {entry.kind === "survey" && (
        <p className="record-answer">{surveyText(entry)}</p>
      )}
      {(isBoard || isWebbing) && view && (
        <ExpandedChart
          tool={view}
          cards={cards}
          nodes={nodes}
          label={ownerName}
          colorLabel={colorLabel}
        />
      )}
      {entry.scenes && (
        <>
          <PointChart entry={entry} />
          <dl className="record-fields">
            {entry.scenes.map((s) => {
              const empty =
                s.value.x === undefined &&
                s.value.y === undefined &&
                s.value.v === undefined;
              return (
                <div key={s.id} className="record-field">
                  <dt>{s.label}</dt>
                  <dd>
                    {empty
                      ? "（まだ置いていない）"
                      : valueText(
                          {
                            template: entry.template,
                            definition: {
                              nameA: entry.nameA ?? "",
                              nameB: entry.nameB ?? "",
                            },
                          } as ThinkingView,
                          s.value,
                        )}
                    {s.reason ? (
                      <span className="record-reason">理由：{s.reason}</span>
                    ) : null}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
      {!isWebbing && entry.nodes && (
        <ul className="record-nodes">
          {entry.nodes.map((n, i) => (
            <li
              key={i}
              className="record-node"
              style={{ marginLeft: `${n.depth * 1.4}em` }}
            >
              {n.text}
            </li>
          ))}
        </ul>
      )}
      {!isBoard && entry.zones && (
        <div className="record-zones">
          {entry.zones.map((z) => (
            <div key={z.id} className="record-zone">
              <span className="record-zone-label">{z.label}</span>
              {z.cards.length === 0 ? (
                <span className="record-empty">（なし）</span>
              ) : (
                z.cards.map((c, i) => (
                  <span key={i} className={`record-card is-${c.color || "none"}`}>
                    {c.text}
                  </span>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PrintTimeline({ record }: { record: StudentRecord }) {
  const groups: { heading: string; entries: RecordEntry[] }[] = [];
  for (const entry of record.entries) {
    const heading = entry.placement
      ? [entry.placement.sheetName, entry.placement.rowLabel]
          .filter(Boolean)
          .join(" ") || "（見出しなし）"
      : "スライドに置かれていないもの";
    const last = groups[groups.length - 1];
    if (last && last.heading === heading) last.entries.push(entry);
    else groups.push({ heading, entries: [entry] });
  }
  if (record.entries.length === 0)
    return <p className="record-none">まだ回答がありません。</p>;
  return (
    <div className="record-timeline">
      {groups.map((g, i) => (
        <section key={i} className="record-time">
          <h3>{g.heading}</h3>
          {g.entries.map((e) => (
            <PrintEntryView
              key={`${e.kind}:${e.refId}`}
              entry={e}
              ownerName={record.name}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function PrintRecord({
  record,
  dateLabel,
}: {
  record: StudentRecord;
  dateLabel: string;
}) {
  return (
    <div className="print-student">
      <h1>{record.name}さんの学びの記録</h1>
      <p className="record-print-date">出力日：{dateLabel}</p>
      <PrintTimeline record={record} />
    </div>
  );
}

function RecordTimeline({ record }: { record: StudentRecord }) {
  const groups: { heading: string; entries: RecordEntry[] }[] = [];
  for (const entry of record.entries) {
    const heading = entry.placement
      ? [entry.placement.sheetName, entry.placement.rowLabel]
          .filter(Boolean)
          .join(" ") || "（見出しなし）"
      : "スライドに置かれていないもの";
    const last = groups[groups.length - 1];
    if (last && last.heading === heading) last.entries.push(entry);
    else groups.push({ heading, entries: [entry] });
  }
  if (record.entries.length === 0)
    return <p className="record-none">まだ回答がありません。</p>;
  return (
    <div className="record-timeline">
      {groups.map((g, i) => (
        <section key={i} className="record-time">
          <h3>{g.heading}</h3>
          {g.entries.map((e) => (
            <EntryView key={`${e.kind}:${e.refId}`} entry={e} />
          ))}
        </section>
      ))}
    </div>
  );
}

/** Stage 3c: the answer-status matrix （生徒×時間）. A cell shows
 * whether the student answered that row's items; clicking it opens
 * the slide the item sits on. Host only — the payload itself is
 * served by the host-only record route. */
function RecordMatrixView({
  matrix,
  onOpenSlide,
}: {
  matrix: RecordMatrix;
  onOpenSlide?: (slideId: string) => void;
}) {
  if (matrix.columns.length === 0)
    return (
      <p className="record-none">
        スライドに置かれた項目がまだありません。
      </p>
    );
  return (
    <div className="record-matrix-wrap">
      <table className="record-matrix">
        <thead>
          <tr>
            <th scope="col" className="record-matrix-name">生徒</th>
            {matrix.columns.map((column) => (
              <th key={column.key} scope="col">
                {[column.sheetName, column.rowLabel]
                  .filter(Boolean)
                  .join(" ") ||
                  column.slideTitle ||
                  "（見出しなし）"}
                <span className="record-matrix-total">
                  {column.total}件
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row) => (
            <tr key={row.userId}>
              <th scope="row" className="record-matrix-name">
                {row.name}
              </th>
              {row.cells.map((cell, i) => {
                const total = matrix.columns[i].total;
                const groupOnly = cell.group > 0 && cell.answered < total;
                const state =
                  cell.answered >= total
                    ? "full"
                    : cell.answered > 0
                      ? "partial"
                      : groupOnly
                        ? "group"
                        : "none";
                const label =
                  state === "full"
                    ? "●"
                    : state === "none"
                      ? "―"
                      : cell.answered === 0 && cell.group >= total
                        ? "班"
                        : `${cell.answered}/${total}${groupOnly ? "・班" : ""}`;
                return (
                  <td key={matrix.columns[i].key}>
                    <button
                      type="button"
                      className={`record-matrix-cell is-${state}`}
                      disabled={!onOpenSlide}
                      onClick={() => onOpenSlide?.(cell.slideId)}
                      aria-label={`${row.name}さん、${matrix.columns[i].rowLabel || matrix.columns[i].slideTitle}：${cell.answered}/${total}件回答${groupOnly ? "（今の班が答えている項目があります）" : ""}。スライドを開く`}
                    >
                      {label}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="record-matrix-note">
        セルを押すと、その時間のスライドを開きます。●は全ての項目に回答済み、数字は回答した項目の数です。「班」は、自分では書いていないけれど今の班が答えているものです（回答の数には入れていません）。
      </p>
    </div>
  );
}

export function LearningRecord({
  deckId,
  isHost,
  onClose,
  onOpenSlide,
  embedded,
}: {
  deckId: string;
  isHost: boolean;
  onClose: () => void;
  onOpenSlide?: (slideId: string) => void;
  /** Inside the teacher console: the console's tab names the view
   * and the console has its own close, so the record drops its own
   * title and close button. */
  embedded?: boolean;
}) {
  const [students, setStudents] = useState<StudentRecord[] | null>(null);
  const [matrix, setMatrix] = useState<RecordMatrix | null>(null);
  const [mode, setMode] = useState<"timeline" | "matrix">("timeline");
  const [own, setOwn] = useState<StudentRecord | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [printMode, setPrintMode] = useState<"one" | "all" | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [identity, setIdentity] = useState<"name-number" | "number" | "name">(
    "name-number",
  );

  const load = () => {
    setError("");
    if (isHost) {
      api<{ students: StudentRecord[]; matrix: RecordMatrix }>(
        `/api/decks/${deckId}/record`,
      )
        .then((r) => {
          setStudents(r.students);
          setMatrix(r.matrix);
          setSelected((prev) =>
            r.students.some((s) => s.userId === prev)
              ? prev
              : (r.students[0]?.userId ?? ""),
          );
        })
        .catch(() => setError("記録を読み込めませんでした。"));
    } else {
      api<{ record: StudentRecord }>(`/api/decks/${deckId}/record/me`)
        .then((r) => setOwn(r.record))
        .catch(() => setError("記録を読み込めませんでした。"));
    }
  };
  useEffect(load, [deckId, isHost]);

  const current = isHost
    ? (students?.find((s) => s.userId === selected) ?? null)
    : own;

  useEffect(() => {
    if (!printMode) return;
    const done = () => setPrintMode(null);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", done);
    };
  }, [printMode]);

  const printDate = new Date().toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const downloadCsv = () => {
    if (!current) return;
    const lines = [["時間", "スライド", "種類", "項目", "内容"].map(csvCell).join(",")];
    for (const e of current.entries) {
      const time = e.placement
        ? [e.placement.sheetName, e.placement.rowLabel].filter(Boolean).join(" ")
        : "";
      const slide = e.placement?.slideTitle ?? "";
      const kind =
        e.kind === "worksheet"
          ? "ワークシート"
          : e.kind === "survey"
            ? "アンケート"
            : "思考ツール";
      if (e.fields)
        for (const f of e.fields)
          lines.push(
            [time, slide, kind, `${e.title}／${f.label}`, fieldText(f)]
              .map(csvCell)
              .join(","),
          );
      if (e.kind === "survey")
        lines.push(
          [time, slide, kind, e.title, surveyText(e)].map(csvCell).join(","),
        );
      if (e.scenes)
        for (const s of e.scenes)
          lines.push(
            [
              time,
              slide,
              kind,
              `${e.title}／${s.label}`,
              s.value.x === undefined &&
              s.value.y === undefined &&
              s.value.v === undefined
                ? "（まだ置いていない）"
                : valueText(
                    {
                      template: e.template,
                      definition: {
                        nameA: e.nameA ?? "",
                        nameB: e.nameB ?? "",
                      },
                    } as ThinkingView,
                    s.value,
                  ),
            ]
              .map(csvCell)
              .join(","),
          );
      if (e.zones)
        for (const z of e.zones)
          for (const c of z.cards)
            lines.push(
              [time, slide, kind, `${e.title}／${z.label}`, c.text]
                .map(csvCell)
                .join(","),
            );
    }
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${current.name}さんの学びの記録.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rubricItems = students
    ? new Set(
        students.flatMap((s) =>
          s.entries
            .filter((e) => e.rubric)
            .map((e) => `${e.kind}:${e.refId}`),
        ),
      ).size
    : 0;

  /** Everyone's answers in one CSV, with the slide rubric on every
   * row and empty 評価/コメント columns, ready to hand to an AI for
   * rubric-based evaluation. Student numbers follow the on-screen
   * order (the class account order), so a number in the CSV points
   * at the same student in the record view. */
  const downloadBulkCsv = () => {
    if (!students) return;
    const ordered = students;
    const head = [
      ...(identity !== "name" ? ["生徒番号"] : []),
      ...(identity !== "number" ? ["生徒名"] : []),
      "時間",
      "種類",
      "項目",
      "設問",
      "回答",
      "ルーブリック",
      "評価",
      "コメント",
    ];
    const lines = [head.map(csvCell).join(",")];
    ordered.forEach((student, index) => {
      const who = [
        ...(identity !== "name" ? [String(index + 1)] : []),
        ...(identity !== "number" ? [student.name] : []),
      ];
      for (const e of student.entries) {
        const time = e.placement
          ? [e.placement.sheetName, e.placement.rowLabel]
              .filter(Boolean)
              .join(" ")
          : "";
        const kind =
          e.kind === "worksheet"
            ? "ワークシート"
            : e.kind === "survey"
              ? "アンケート"
              : "思考ツール";
        const rubric = e.rubric ? rubricText(e.rubric) : "";
        const row = (question: string, answer: string) =>
          lines.push(
            [...who, time, kind, e.title, question, answer, rubric, "", ""]
              .map(csvCell)
              .join(","),
          );
        if (e.fields)
          for (const f of e.fields)
            row(
              f.label,
              fieldText(f) + (f.reason ? `\n理由：${f.reason}` : ""),
            );
        if (e.kind === "survey") row(e.question ?? "", surveyText(e));
        if (e.scenes)
          for (const s of e.scenes) {
            const empty =
              s.value.x === undefined &&
              s.value.y === undefined &&
              s.value.v === undefined;
            row(
              s.label,
              (empty
                ? "（まだ置いていない）"
                : valueText(
                    {
                      template: e.template,
                      definition: {
                        nameA: e.nameA ?? "",
                        nameB: e.nameB ?? "",
                      },
                    } as ThinkingView,
                    s.value,
                  )) +
                (s.reason ? `\n理由：${s.reason}` : ""),
            );
          }
        if (e.zones)
          for (const z of e.zones) {
            if (!z.cards.length) row(z.label, "（未入力）");
            for (const c of z.cards) row(z.label, c.text);
          }
        if (e.nodes?.length)
          row(
            "ウェビングのノード",
            e.nodes
              .map((n) => `${"　".repeat(n.depth)}${n.text}`)
              .join("\n"),
          );
      }
    });
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "全員分の学びの記録.csv";
    a.click();
    URL.revokeObjectURL(url);
    setBulkOpen(false);
  };

  return (
    <div className={embedded ? "learning-record embedded" : "learning-record"}>
      <div className="learning-record-head">
        {!embedded && <h2>学びの記録</h2>}
        <div className="learning-record-actions">
          <button type="button" onClick={load}>
            最新にする
          </button>
          <button type="button" onClick={downloadCsv} disabled={!current}>
            CSVで保存
          </button>
          {isHost && students && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              disabled={!students.length}
            >
              全員分を一括CSV出力
            </button>
          )}
          <button
            type="button"
            onClick={() => setPrintMode("one")}
            disabled={!current}
          >
            印刷・PDF
          </button>
          {isHost && students && (
            <button
              type="button"
              onClick={() => setPrintMode("all")}
              disabled={!students.length}
            >
              全員分を印刷・PDF
            </button>
          )}
          {!embedded && (
            <button type="button" onClick={onClose}>
              閉じる
            </button>
          )}
        </div>
      </div>
      {error && (
        <p className="record-error" role="alert">
          {error}
        </p>
      )}
      {isHost && students && (
        <div className="record-modes" role="tablist" aria-label="見方を選ぶ">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "timeline"}
            className={mode === "timeline" ? "is-active" : ""}
            onClick={() => setMode("timeline")}
          >
            タイムライン
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "matrix"}
            className={mode === "matrix" ? "is-active" : ""}
            onClick={() => setMode("matrix")}
          >
            回答状況
          </button>
        </div>
      )}
      {isHost && students && mode === "timeline" && (
        <div className="record-students" role="tablist" aria-label="生徒を選ぶ">
          {students.map((s) => (
            <button
              key={s.userId}
              type="button"
              role="tab"
              aria-selected={selected === s.userId}
              className={selected === s.userId ? "is-active" : ""}
              onClick={() => setSelected(s.userId)}
            >
              {s.name}
              <span className="record-count">
                {s.answered}/{s.total}
              </span>
            </button>
          ))}
          {students.length === 0 && (
            <p className="record-none">参加者がまだいません。</p>
          )}
        </div>
      )}
      {!isHost && own && (
        <p className="record-mine-note">
          {own.name}さんの記録です（{own.answered}/{own.total} 件の回答）。
        </p>
      )}
      {isHost && mode === "matrix" ? (
        matrix ? (
          <RecordMatrixView matrix={matrix} onOpenSlide={onOpenSlide} />
        ) : (
          !error && <p className="record-none">読み込んでいます…</p>
        )
      ) : current ? (
        <>
          <RecordTimeline record={current} />
        </>
      ) : (
        !error && <p className="record-none">読み込んでいます…</p>
      )}
      {printMode === "one" &&
        current &&
        createPortal(
          <div className="print-export learning-record-print">
            <PrintRecord record={current} dateLabel={printDate} />
          </div>,
          document.body,
        )}
      {printMode === "all" &&
        students &&
        createPortal(
          <div className="print-export learning-record-print">
            {students.map((s) => (
              <PrintRecord key={s.userId} record={s} dateLabel={printDate} />
            ))}
          </div>,
          document.body,
        )}
      {printMode &&
        createPortal(
          <style>
            {"@media print { @page { size: A4 portrait; margin: 12mm; } }"}
          </style>,
          document.head,
        )}
      {bulkOpen &&
        createPortal(
          <div
            className="record-bulk-backdrop"
            onClick={() => setBulkOpen(false)}
          >
            <div
              className="record-bulk-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="全員分を一括CSV出力"
              onClick={(e) => e.stopPropagation()}
            >
              <h3>全員分を一括CSV出力（AI評価用）</h3>
              <p>
                全員の回答を1つのCSVにまとめます。ルーブリックはスライドに入っているルーブリック表から自動で取り込み、各行に付けます。AIに読み込ませると、ルーブリックに照らして「評価」「コメント」欄に評価を書いてもらえます。
              </p>
              <p>
                {rubricItems > 0
                  ? `ルーブリックが付く項目：${rubricItems}件`
                  : "スライドにルーブリック表（左上が「観点」の表）が見つかりませんでした。ルーブリック欄は空で出力されます。"}
              </p>
              <fieldset className="record-bulk-identity">
                <legend>生徒の識別</legend>
                <label>
                  <input
                    type="radio"
                    name="record-bulk-identity"
                    checked={identity === "name-number"}
                    onChange={() => setIdentity("name-number")}
                  />
                  名前と番号
                </label>
                <label>
                  <input
                    type="radio"
                    name="record-bulk-identity"
                    checked={identity === "number"}
                    onChange={() => setIdentity("number")}
                  />
                  番号だけ（名前は出しません）
                </label>
                <label>
                  <input
                    type="radio"
                    name="record-bulk-identity"
                    checked={identity === "name"}
                    onChange={() => setIdentity("name")}
                  />
                  名前だけ
                </label>
                <p className="record-bulk-note">
                  番号は、学びの記録に並ぶ順（アカウントの読み込み順）に1から振ります。画面の並びと番号が一致します。
                </p>
              </fieldset>
              <div className="record-bulk-actions">
                <button
                  type="button"
                  className="button"
                  onClick={downloadBulkCsv}
                >
                  CSVをダウンロード
                </button>
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setBulkOpen(false)}
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
