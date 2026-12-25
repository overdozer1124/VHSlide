import { useContext, useEffect, useRef, useState } from "react";
import { api } from "./cloud";
import {
  parseWorksheet,
  TEXT_PLACEHOLDER_DEFAULT,
  type WorksheetDefinition,
  type WorksheetField,
  type WorksheetView,
} from "./worksheets";
import type { SurveyView } from "./surveys";
import type { FormDraft } from "./formEditing";
import { worksheetTemplate } from "./worksheetTemplates";
import { useWorksheets } from "./WorksheetContext";
import { SurveySlideContext } from "./SurveySlideContext";
import type { Element } from "./model";
import {
  embedHostName,
  normalizeEmbedUrl,
  parseEmbedBinding,
  type EmbedOutputDecl,
  type EmbedOutputLink,
} from "./embedBinding";
import {
  embedDeclNeedsSetup,
  fieldForEmbedOutput,
} from "./embedFieldCreate";
import { embedTypeFitsField, embedTypeLabel } from "./embedProtocol";
import { fileToEmbedPoster } from "./embedPoster";
import {
  captureEmbedScreenPoster,
  screenCaptureSupported,
} from "./embedScreenCapture";

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function definitionFrom(sheet: WorksheetView): WorksheetDefinition {
  return copy({
    title: sheet.title,
    description: sheet.description,
    fontSize: sheet.fontSize,
    modalLayout: sheet.modalLayout,
    fields: sheet.fields,
    sections: sheet.sections,
  });
}

/**
 * Host-only editor shown in the right sidebar when a worksheet, survey or
 * response-field object on the slide is selected, so the form's items can
 * be edited without opening the form dialog and drilling down to them.
 * Saves go through the same /edit endpoints as the form panels.
 */
export function WorksheetSidebarEditor({
  sheet,
  deckId,
  elementId,
  fieldId,
  onFormSaved,
}: {
  sheet: WorksheetView;
  deckId: string;
  elementId: string;
  // When a single response field is selected, only that field is shown:
  // the other items of the worksheet do not belong to the selected object.
  fieldId?: string;
  onFormSaved: (draft: FormDraft) => boolean;
}) {
  const worksheets = useWorksheets();
  const [base, setBase] = useState(sheet);
  const [draft, setDraft] = useState(() => definitionFrom(sheet));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);
  const fieldRefs = useRef(new Map<string, HTMLFieldSetElement>());
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(definitionFrom(base));
  useEffect(() => {
    if (sheet.id !== base.id) return;
    if (sheet === base) return;
    if (!dirty) {
      setBase(sheet);
      setDraft(definitionFrom(sheet));
    } else setStale(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet]);
  useEffect(() => {
    if (!fieldId) return;
    const node = fieldRefs.current.get(fieldId);
    node?.scrollIntoView({ block: "nearest" });
  }, [fieldId]);
  const single =
    !!fieldId && draft.fields.some((f) => f.id === fieldId);
  function reload() {
    setBase(sheet);
    setDraft(definitionFrom(sheet));
    setStale(false);
    setError("");
    setMessage("");
  }
  function editField(id: string, patch: Partial<WorksheetField>) {
    setDraft((d) => ({
      ...d,
      fields: d.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }
  function changeKind(f: WorksheetField, kind: WorksheetField["kind"]) {
    editField(f.id, {
      kind,
      placeholder:
        (kind === "drawing" || kind === "free") &&
        f.placeholder === TEXT_PLACEHOLDER_DEFAULT
          ? ""
          : f.placeholder,
      hideLabel: kind === "checkbox" ? undefined : f.hideLabel,
      labelLayout: kind === "checkbox" ? undefined : f.labelLayout,
      labelVertical: kind === "checkbox" ? undefined : f.labelVertical,
      labelCompact: kind === "checkbox" ? undefined : f.labelCompact,
      aggregatePublic:
        kind === "single" || kind === "multiple" ? f.aggregatePublic : undefined,
      optionsVertical:
        kind === "single" || kind === "multiple" ? f.optionsVertical : undefined,
      reason:
        kind === "single" || kind === "multiple" ? f.reason : undefined,
      orderAsListed: kind === "order" ? f.orderAsListed : undefined,
      radar:
        kind === "radar"
          ? (f.radar ?? {
              axes: ["項目1", "項目2", "項目3", "項目4", "項目5", "項目6"],
              series: ["場面1", "場面2"],
              min: 1,
              max: 5,
            })
          : undefined,
      ...(kind === "radar" ? { wide: true } : {}),
      options:
        kind === "single" || kind === "multiple" || kind === "order"
          ? ["はい", "いいえ"]
          : [],
    });
  }
  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.fields.length) return;
    const fields = [...draft.fields];
    const a = fields[index],
      b = fields[target];
    fields[index] = { ...b, section: a.section, sectionId: a.sectionId };
    fields[target] = { ...a, section: b.section, sectionId: b.sectionId };
    setDraft((d) => ({ ...d, fields }));
  }
  function addField() {
    const last = draft.fields[draft.fields.length - 1];
    const field = {
      ...worksheetTemplate("blank").fields[0],
      section: last?.section ?? "",
      sectionId: last?.sectionId,
    };
    setDraft((d) => ({ ...d, fields: [...d.fields, field] }));
  }
  async function save() {
    if (busy) return;
    setError("");
    setMessage("");
    try {
      draft.fields.forEach((field, index) => {
        if (
          (field.kind === "single" ||
            field.kind === "multiple" ||
            field.kind === "order") &&
          (field.options.length < 2 ||
            field.options.length > 10 ||
            field.options.some((o) => !o.trim()) ||
            new Set(field.options).size !== field.options.length)
        )
          throw new Error(
            `入力欄 ${index + 1} の選択肢を、空行・重複のない2〜10項目で入力してください。`,
          );
      });
      const definition = parseWorksheet(draft);
      setBusy(true);
      const data = await api<{ worksheets: WorksheetView[] }>(
        `/api/decks/${deckId}/worksheets/${base.id}/edit`,
        {
          method: "POST",
          body: JSON.stringify({ expected: definitionFrom(base), definition }),
        },
      );
      worksheets.update(data.worksheets);
      const saved = data.worksheets.find((item) => item.id === base.id);
      if (!saved) throw new Error("保存後のワークシートを確認できませんでした。");
      if (
        !onFormSaved({
          kind: "worksheet",
          id: saved.id,
          deckId,
          elementId,
          expected: definitionFrom(base),
          value: {
            title: saved.title,
            description: saved.description,
            fontSize: saved.fontSize,
            modalLayout: saved.modalLayout,
            fields: saved.fields,
            sections: saved.sections,
          },
        })
      )
        setError(
          "内容は保存されましたが、スライドのプレビュー更新を確認できませんでした。",
        );
      setBase(saved);
      setDraft(definitionFrom(saved));
      setStale(false);
      setMessage("保存しました。");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const existing = (id: string) => base.fields.some((f) => f.id === id);
  let lastSection: string | null = null;
  return (
    <section className="form-sidebar-editor" aria-label="ワークシートの項目を編集">
      <h3>項目を編集</h3>
      <div className="worksheet-save form-sidebar-actions">
        <button type="button" disabled={busy || !dirty} onClick={() => void save()}>
          保存する
        </button>
        <button type="button" disabled={busy || !dirty} onClick={reload}>
          元に戻す
        </button>
      </div>
      {single ? (
        <p className="form-sidebar-target">
          ワークシート「{draft.title}」の項目
        </p>
      ) : (
        <>
          <label>
            ワークシート名
            <input
              value={draft.title}
              maxLength={200}
              onChange={(e) =>
                setDraft((d) => ({ ...d, title: e.target.value }))
              }
            />
          </label>
          <label>
            説明
            <input
              value={draft.description}
              maxLength={500}
              onChange={(e) =>
                setDraft((d) => ({ ...d, description: e.target.value }))
              }
            />
          </label>
        </>
      )}
      {draft.fields.map((f, i) => {
        if (single && f.id !== fieldId) return null;
        const sectionKey = f.sectionId ?? f.section;
        const heading =
          !single && sectionKey !== lastSection ? f.section : "";
        lastSection = sectionKey;
        return (
          <div key={f.id}>
            {heading ? <h4 className="form-sidebar-section">{heading}</h4> : null}
            <fieldset
              className={`worksheet-field-editor${fieldId === f.id ? " form-sidebar-highlight" : ""}`}
              ref={(node) => {
                if (node) fieldRefs.current.set(f.id, node);
                else fieldRefs.current.delete(f.id);
              }}
            >
              <legend>入力欄 {i + 1}</legend>
              <label>
                項目名
                <input
                  required
                  aria-label={`項目名${i + 1}`}
                  maxLength={200}
                  value={f.label}
                  onChange={(e) => editField(f.id, { label: e.target.value })}
                />
              </label>
              <label>
                形式
                <select
                  aria-label={`入力形式${i + 1}`}
                  disabled={existing(f.id)}
                  value={f.kind}
                  onChange={(e) =>
                    changeKind(f, e.target.value as WorksheetField["kind"])
                  }
                >
                  <option value="text">記述欄</option>
                  <option value="drawing">画像・手描き</option>
                  <option value="free">自由入力（手描き＋文字）</option>
                  <option value="checkbox">チェック欄</option>
                  <option value="single">単一選択</option>
                  <option value="multiple">複数選択</option>
                  <option value="order">順番を選ぶ（並べ替え）</option>
                  <option value="radar">数値とレーダーチャート</option>
                </select>
              </label>
              {(f.kind === "text" ||
                f.kind === "drawing" ||
                f.kind === "free") && (
                <label>
                  {f.kind === "drawing"
                    ? "貼り付け前の案内文"
                    : f.kind === "free"
                      ? "入力前の案内文"
                      : "入力例"}
                  <input
                    maxLength={200}
                    value={f.placeholder}
                    onChange={(e) =>
                      editField(f.id, { placeholder: e.target.value })
                    }
                  />
                </label>
              )}
              {(f.kind === "single" ||
                f.kind === "multiple" ||
                f.kind === "order") && (
                <>
                  <label>
                    {f.kind === "order"
                      ? "項目（1行1項目・2〜10項目）"
                      : "選択肢（1行1項目・2〜10項目）"}
                    <textarea
                      value={f.options.join("\n")}
                      onChange={(e) =>
                        editField(f.id, {
                          options: e.target.value.split("\n"),
                        })
                      }
                    />
                  </label>
                  {f.kind === "order" && (
                    <>
                      <label>
                        並び替え前の表示
                        <select
                          aria-label={`入力欄${i + 1}の並び替え前の表示`}
                          value={f.orderAsListed ? "asis" : "shuffle"}
                          onChange={(e) =>
                            editField(f.id, {
                              orderAsListed:
                                e.target.value === "asis" ? true : undefined,
                            })
                          }
                        >
                          <option value="shuffle">
                            ランダムな順番で表示
                          </option>
                          <option value="asis">入力した順番で表示</option>
                        </select>
                      </label>
                      <p className="worksheet-order-note">
                        {f.orderAsListed
                          ? "回答する人には項目が入力した順番のまま表示され、タップした順番がそのまま回答になります。"
                          : "回答する人には項目がランダムな順番で表示され、タップした順番がそのまま回答になります。元の順番のまま表示されることはありません。"}
                      </p>
                    </>
                  )}
                  {(f.kind === "single" || f.kind === "multiple") && (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!f.reason}
                        disabled={existing(f.id) && !!f.reason}
                        onChange={(e) =>
                          editField(f.id, {
                            reason: e.target.checked || undefined,
                          })
                        }
                      />{" "}
                      選択した理由を書く欄を追加
                    </label>
                  )}
                  {(f.kind === "single" || f.kind === "multiple") && (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!f.optionsVertical}
                        onChange={(e) =>
                          editField(f.id, {
                            optionsVertical: e.target.checked || undefined,
                          })
                        }
                      />{" "}
                      選択肢を縦に並べる
                    </label>
                  )}
                </>
              )}
              {f.kind === "radar" && f.radar && (
                <div className="radar-config">
                  <label>
                    項目（1行1項目・3〜10項目）
                    <textarea
                      aria-label={`レーダーチャートの項目${i + 1}`}
                      value={f.radar.axes.join("\n")}
                      onChange={(event) =>
                        editField(f.id, {
                          radar: {
                            ...f.radar!,
                            axes: event.target.value.split("\n"),
                          },
                        })
                      }
                    />
                  </label>
                  <label>
                    比較する場面（1行1項目・1〜4項目）
                    <textarea
                      aria-label={`レーダーチャートの場面${i + 1}`}
                      value={f.radar.series.join("\n")}
                      onChange={(event) =>
                        editField(f.id, {
                          radar: {
                            ...f.radar!,
                            series: event.target.value.split("\n"),
                          },
                        })
                      }
                    />
                  </label>
                  <div className="radar-config-range">
                    <label>
                      最小値
                      <input
                        aria-label={`レーダーチャートの最小値${i + 1}`}
                        type="number"
                        min={0}
                        max={99}
                        disabled={existing(f.id)}
                        value={f.radar.min}
                        onChange={(event) =>
                          editField(f.id, {
                            radar: {
                              ...f.radar!,
                              min: Number(event.target.value),
                            },
                          })
                        }
                      />
                    </label>
                    <label>
                      最大値
                      <input
                        aria-label={`レーダーチャートの最大値${i + 1}`}
                        type="number"
                        min={1}
                        max={100}
                        disabled={existing(f.id)}
                        value={f.radar.max}
                        onChange={(event) =>
                          editField(f.id, {
                            radar: {
                              ...f.radar!,
                              max: Number(event.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  </div>
                  {existing(f.id) && (
                    <small>
                      回答との対応を保つため、既存の項目数・場面数・数値の範囲は変更できません。名称は変更できます。
                    </small>
                  )}
                </div>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={f.wide}
                  onChange={(e) => editField(f.id, { wide: e.target.checked })}
                />{" "}
                横幅いっぱいに配置
              </label>
              {f.kind !== "checkbox" && (
                <label>
                  <input
                    type="checkbox"
                    checked={!!f.hideLabel}
                    aria-label={`入力欄${i + 1}の項目名を表示しない`}
                    onChange={(e) =>
                      editField(f.id, {
                        hideLabel: e.target.checked || undefined,
                      })
                    }
                  />{" "}
                  項目名（見出し）を表示しない
                </label>
              )}
              <details className="worksheet-layout-settings">
                <summary>入力欄の大きさ・文字を調整</summary>
                <p>空欄では自動になります。幅は配置先の横幅に対する割合です。</p>
                <div className="worksheet-layout-controls">
                  <label>
                    幅（%）
                    <input
                      type="number"
                      aria-label={`入力欄${i + 1}の幅`}
                      min={20}
                      max={100}
                      placeholder="自動"
                      value={f.widthPercent ?? ""}
                      onChange={(event) =>
                        editField(f.id, {
                          widthPercent:
                            event.target.value === ""
                              ? undefined
                              : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    高さ（px）
                    <input
                      type="number"
                      aria-label={`入力欄${i + 1}の高さ`}
                      min={32}
                      max={400}
                      placeholder="自動"
                      value={f.inputHeight ?? ""}
                      onChange={(event) =>
                        editField(f.id, {
                          inputHeight:
                            event.target.value === ""
                              ? undefined
                              : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    文字（px）
                    <input
                      type="number"
                      aria-label={`入力欄${i + 1}の文字の大きさ`}
                      min={12}
                      max={60}
                      placeholder="全体と同じ"
                      value={f.fontSize ?? ""}
                      onChange={(event) =>
                        editField(f.id, {
                          fontSize:
                            event.target.value === ""
                              ? undefined
                              : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                </div>
                {f.kind !== "checkbox" && (
                  <div className="worksheet-layout-controls">
                    <label>
                      見出しの位置
                      <select
                        aria-label={`入力欄${i + 1}の見出しの位置`}
                        value={f.labelLayout ?? "top"}
                        onChange={(event) =>
                          editField(f.id, {
                            labelLayout:
                              event.target.value === "left"
                                ? "left"
                                : undefined,
                            labelVertical:
                              event.target.value === "left"
                                ? f.labelVertical
                                : undefined,
                          })
                        }
                      >
                        <option value="top">上</option>
                        <option value="left">左</option>
                      </select>
                    </label>
                    {f.labelLayout === "left" && (
                      <label>
                        <input
                          type="checkbox"
                          aria-label={`入力欄${i + 1}の見出しを縦書きにする`}
                          checked={!!f.labelVertical}
                          onChange={(event) =>
                            editField(f.id, {
                              labelVertical:
                                event.target.checked || undefined,
                            })
                          }
                        />{" "}
                        見出しを縦書き
                      </label>
                    )}
                    <label>
                      <input
                        type="checkbox"
                        aria-label={`入力欄${i + 1}の見出しを詰める`}
                        checked={!!f.labelCompact}
                        onChange={(event) =>
                          editField(f.id, {
                            labelCompact: event.target.checked || undefined,
                          })
                        }
                      />{" "}
                      見出しを詰める
                    </label>
                  </div>
                )}
              </details>
              {!single && (
                <div className="worksheet-editor-actions">
                  <button
                    type="button"
                    disabled={i === 0}
                    aria-label={`入力欄${i + 1}を上へ移動`}
                    onClick={() => move(i, -1)}
                  >
                    上へ
                  </button>
                  <button
                    type="button"
                    disabled={i === draft.fields.length - 1}
                    aria-label={`入力欄${i + 1}を下へ移動`}
                    onClick={() => move(i, 1)}
                  >
                    下へ
                  </button>
                  <button
                    type="button"
                    aria-label={`入力欄${i + 1}を削除`}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        fields: d.fields.filter((x) => x.id !== f.id),
                      }))
                    }
                  >
                    削除
                  </button>
                </div>
              )}
            </fieldset>
          </div>
        );
      })}
      {!single && (
        <div className="worksheet-editor-actions">
          <button type="button" onClick={addField}>
            入力欄を追加
          </button>
        </div>
      )}
      {stale && (
        <p role="alert">
          他の画面で内容が更新されています。
          <button type="button" onClick={reload}>
            最新の内容を読み込む
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p>{message}</p>}
      <div className="worksheet-save">
        <button type="button" disabled={busy || !dirty} onClick={() => void save()}>
          保存する
        </button>
        <button type="button" disabled={busy || !dirty} onClick={reload}>
          元に戻す
        </button>
      </div>
      <p className="inspector-note">
        セクションの追加・変更や受付の開始・終了は、フォーム画面から行えます。
      </p>
    </section>
  );
}

export function SurveySidebarEditor({
  survey,
  deckId,
  elementId,
  onFormSaved,
}: {
  survey: SurveyView;
  deckId: string;
  elementId: string;
  onFormSaved: (draft: FormDraft) => boolean;
}) {
  const surveyContext = useContext(SurveySlideContext);
  const [base, setBase] = useState(survey);
  const [question, setQuestion] = useState(survey.question);
  const [options, setOptions] = useState<string[]>(survey.options);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);
  const dirty =
    question !== base.question ||
    JSON.stringify(options) !== JSON.stringify(base.options);
  useEffect(() => {
    if (survey.id !== base.id || survey === base) return;
    if (!dirty) {
      setBase(survey);
      setQuestion(survey.question);
      setOptions(survey.options);
    } else setStale(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survey]);
  function reload() {
    setBase(survey);
    setQuestion(survey.question);
    setOptions(survey.options);
    setStale(false);
    setError("");
    setMessage("");
  }
  async function save() {
    if (busy) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const data = await api<{ surveys: SurveyView[] }>(
        `/api/decks/${deckId}/surveys/${base.id}/edit`,
        {
          method: "POST",
          body: JSON.stringify({
            expected: {
              question: base.question,
              kind: base.kind,
              options: base.options,
            },
            question,
            options: base.kind === "text" ? [] : options,
          }),
        },
      );
      surveyContext.onUpdated(data.surveys, deckId, surveyContext.userId);
      const saved = data.surveys.find((item) => item.id === base.id);
      if (!saved) throw new Error("保存後のアンケートを確認できませんでした。");
      if (
        !onFormSaved({
          kind: "survey",
          id: saved.id,
          deckId,
          elementId,
          expected: {
            question: base.question,
            kind: base.kind,
            options: base.options,
          },
          value: {
            question: saved.question,
            kind: saved.kind,
            options: saved.options,
          },
        })
      )
        setError(
          "内容は保存されましたが、スライドのプレビュー更新を確認できませんでした。",
        );
      setBase(saved);
      setQuestion(saved.question);
      setOptions(saved.options);
      setStale(false);
      setMessage("保存しました。");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="form-sidebar-editor" aria-label="アンケートの項目を編集">
      <h3>項目を編集</h3>
      <div className="worksheet-save form-sidebar-actions">
        <button type="button" disabled={busy || !dirty} onClick={() => void save()}>
          保存する
        </button>
        <button type="button" disabled={busy || !dirty} onClick={reload}>
          元に戻す
        </button>
      </div>
      <label>
        質問
        <textarea
          aria-label="アンケートの質問"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={200}
          required
          disabled={busy}
        />
      </label>
      <p>
        回答形式：
        {base.kind === "text"
          ? "記述式"
          : base.kind === "multiple"
            ? "選択式（複数選ぶ）"
            : "選択式（1つ選ぶ）"}
      </p>
      {base.kind !== "text" && (
        <fieldset disabled={busy}>
          <legend>選択肢（2〜10項目）</legend>
          {options.map((option, i) => (
            <div className="survey-option-edit" key={i}>
              <input
                aria-label={`選択肢${i + 1}`}
                value={option}
                maxLength={60}
                required
                onChange={(e) =>
                  setOptions((o) => o.map((v, j) => (j === i ? e.target.value : v)))
                }
              />
              <button
                type="button"
                className="button outline"
                aria-label={`選択肢${i + 1}を削除`}
                disabled={options.length <= 2 || i < base.options.length}
                onClick={() =>
                  setOptions((o) => o.filter((_, j) => j !== i))
                }
              >
                削除
              </button>
            </div>
          ))}
          <button
            type="button"
            className="button outline"
            disabled={options.length >= 10}
            onClick={() => setOptions((o) => [...o, ""])}
          >
            選択肢を追加
          </button>
        </fieldset>
      )}
      {stale && (
        <p role="alert">
          他の画面で内容が更新されています。
          <button type="button" onClick={reload}>
            最新の内容を読み込む
          </button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p>{message}</p>}
      <div className="worksheet-save">
        <button type="button" disabled={busy || !dirty} onClick={() => void save()}>
          保存する
        </button>
        <button type="button" disabled={busy || !dirty} onClick={reload}>
          元に戻す
        </button>
      </div>
      <p className="inspector-note">
        受付の開始・終了や集計の共有は、フォーム画面から行えます。
      </p>
    </section>
  );
}

/**
 * Sidebar editor for a slide-placed embedded app: the URL is part of the
 * element itself, so saving is a plain element patch (no server round-trip).
 */
export function EmbedSidebarEditor({
  element,
  onChange,
}: {
  element: Element;
  onChange: (patch: Partial<Element>) => void;
}) {
  const current = element.embed?.url ?? "";
  const [url, setUrl] = useState(current);
  const [posterBusy, setPosterBusy] = useState(false);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const savedRef = useRef(current);
  useEffect(() => {
    // 自分の保存でURLが変わったときは入力とメッセージを消さない。
    // 元に戻すなどで外から変わったときだけ、表示を追随させる。
    if (current !== savedRef.current) {
      savedRef.current = current;
      setUrl(current);
    }
    setError("");
  }, [current, element.id]);
  const dirty = url.trim() !== current;
  return (
    <section className="embed-sidebar-editor" aria-label="埋め込みアプリの設定">
      <h3>埋め込みアプリ</h3>
      <label>
        アプリのURL
        <input
          type="url"
          value={url}
          placeholder="https://…"
          onChange={(event) => {
            setUrl(event.target.value);
            setMessage("");
          }}
        />
      </label>
      {error && (
        <p role="alert" className="embed-panel-error">
          {error}
        </p>
      )}
      {message && <p className="embed-sidebar-message">{message}</p>}
      <button
        type="button"
        className="button"
        disabled={!dirty}
        onClick={() => {
          try {
            const binding = parseEmbedBinding({
              url: normalizeEmbedUrl(url),
            });
            savedRef.current = binding.url;
            onChange({
              embed: binding,
              text: `アプリ：${embedHostName(binding.url)}`,
            });
            setError("");
            setMessage("URLを変更しました。");
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        URLを変更
      </button>
      {element.embed?.poster && (
        <img
          className="embed-sidebar-poster"
          src={element.embed.poster}
          alt="サムネイル"
        />
      )}
      <label className="button outline embed-poster-picker">
        {posterBusy
          ? "サムネイルを作っています…"
          : element.embed?.poster
            ? "画像を変える"
            : "画像を選んでサムネイルにする"}
        <input
          type="file"
          accept="image/*"
          aria-label="サムネイルにする画像"
          hidden
          disabled={posterBusy || captureBusy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setPosterBusy(true);
            setError("");
            void fileToEmbedPoster(file)
              .then((poster) => {
                onChange({ embed: { ...element.embed!, poster } });
                setMessage("サムネイルを設定しました。");
              })
              .catch((e: Error) => setError(e.message))
              .finally(() => setPosterBusy(false));
          }}
        />
      </label>
      {screenCaptureSupported() && (
        <>
          <button
            type="button"
            className="button outline"
            disabled={posterBusy || captureBusy}
            onClick={() => {
              const target = document.querySelector<HTMLElement>(
                `[data-embed-element="${element.id}"]`,
              );
              if (!target) {
                setError(
                  "スライド上のアプリが見えていません。アプリのあるページを開いてください。",
                );
                return;
              }
              setCaptureBusy(true);
              setError("");
              setMessage("");
              void captureEmbedScreenPoster(target)
                .then((poster) => {
                  onChange({ embed: { ...element.embed!, poster } });
                  setMessage("サムネイルを設定しました。");
                })
                .catch((e: Error) => setError(e.message))
                .finally(() => setCaptureBusy(false));
            }}
          >
            {captureBusy ? "撮影しています…" : "現在の画面をサムネイルにする"}
          </button>
          <p className="embed-panel-note">
            アプリを「操作する」状態にして見せたい画面を出してから押してください。画面の共有では「このタブ」を選びます。撮影の間だけ、選択の枠やボタンは隠れます。
          </p>
        </>
      )}
      {element.embed?.poster ? (
        <button
          type="button"
          className="button outline"
          onClick={() => {
            savedRef.current = current;
            const { poster: _poster, ...rest } = element.embed!;
            onChange({ embed: rest });
            setMessage("サムネイルを消しました。開いたときに撮影し直します。");
          }}
        >
          サムネイルを取り直す
        </button>
      ) : (
        <p className="embed-panel-note">
          サムネイルはまだありません。橋渡しスクリプトを入れた自作アプリは、スライドを開いたときに自動で撮影されます。ほかのアプリは、上のボタンから画像を選んでサムネイルにできます。
        </p>
      )}
      <p className="embed-panel-note">
        埋め込みを禁止しているサイトは表示されません。
      </p>
      <EmbedOutputsEditor element={element} onChange={onChange} />
    </section>
  );
}

/**
 * 「回答欄への保存」：アプリが宣言した出力ごとに、その出力専用の回答欄を
 * ワークシートへ新規に追加して結びつける。既存の欄から選ぶ方式は、設問の
 * 回答と混ざって分かりにくいため採らない（ODN 指示 2026-12-04）。
 * 追加しなければ何も保存しない。作った欄は通常の回答欄として扱われる。
 */
function EmbedOutputsEditor({
  element,
  onChange,
}: {
  element: Element;
  onChange: (patch: Partial<Element>) => void;
}) {
  const worksheets = useWorksheets();
  const embed = element.embed!;
  const declared = embed.declared ?? [];
  const links = embed.outputs ?? [];
  const deckId = worksheets.deckId;
  const [targetId, setTargetId] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");
  const target =
    worksheets.sheets.find((s) => s.id === targetId) ?? worksheets.sheets[0];
  const keys = [
    ...declared.map((d) => d.key),
    ...links.map((l) => l.key).filter((k) => !declared.some((d) => d.key === k)),
  ];
  const unlinked = declared.filter(
    (d) => !links.some((l) => l.key === d.key),
  );
  function applyLinks(next: EmbedOutputLink[]) {
    const { outputs: _old, ...base } = embed;
    onChange({ embed: next.length ? { ...base, outputs: next } : base });
  }
  function unlink(key: string) {
    applyLinks(links.filter((l) => l.key !== key));
  }
  async function createField(
    decl: EmbedOutputDecl,
    base: EmbedOutputLink[],
  ): Promise<EmbedOutputLink[]> {
    if (!deckId || !target) return base;
    const field = fieldForEmbedOutput(decl, target);
    const data = await api<{ worksheets: WorksheetView[] }>(
      `/api/decks/${deckId}/worksheets/${target.id}/field`,
      { method: "POST", body: JSON.stringify({ field }) },
    );
    worksheets.update(data.worksheets);
    return [
      ...base.filter((l) => l.key !== decl.key),
      { key: decl.key, deckId, worksheetId: target.id, fieldId: field.id },
    ];
  }
  async function createAndLink(decls: EmbedOutputDecl[]) {
    if (busyKey || !deckId || !target) return;
    setBusyKey(decls.length === 1 ? decls[0].key : "all");
    setError("");
    try {
      let next = links;
      for (const decl of decls) next = await createField(decl, next);
      applyLinks(next);
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : "回答欄を追加できませんでした。通信状態を確認して、もう一度お試しください。",
      );
    } finally {
      setBusyKey("");
    }
  }
  return (
    <div className="embed-outputs" aria-label="回答欄への保存">
      <h4>回答欄への保存</h4>
      {!keys.length ? (
        <p className="embed-panel-note">
          このアプリは回答欄への保存に対応していません。対応したアプリは、スライドで開くと出力（保存できる結果）を知らせてきて、ここで出力専用の回答欄を追加できるようになります。
          <a href="/v1/embed-apps.md" target="_blank" rel="noreferrer">
            対応アプリの作り方（作者向けの説明）
          </a>
        </p>
      ) : !worksheets.enabled || !deckId ? (
        <p className="embed-panel-note">
          回答欄の追加は、クラウドに保存した作品で行えます。
        </p>
      ) : (
        <>
          <p className="embed-panel-note">
            出力ごとに「回答欄を追加して結びつける」を押すと、その出力専用の回答欄がワークシートに新しく作られ、生徒がアプリを操作した結果が自動で保存されます。追加しなければ保存しません。先生の画面では保存されません。
          </p>
          {unlinked.length > 0 &&
            (worksheets.sheets.length === 0 ? (
              <p className="embed-panel-note">
                ワークシートがまだありません。先にワークシートを作ると、ここから回答欄を追加できます。
              </p>
            ) : worksheets.sheets.length > 1 ? (
              <label className="embed-output-row">
                <span>追加先のワークシート</span>
                <select
                  aria-label="追加先のワークシート"
                  value={target?.id ?? ""}
                  onChange={(event) => setTargetId(event.target.value)}
                >
                  {worksheets.sheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="embed-panel-note">
                追加先のワークシート：{worksheets.sheets[0].title}
              </p>
            ))}
          {unlinked.length >= 2 && target && (
            <button
              type="button"
              className="button outline"
              disabled={!!busyKey}
              onClick={() => void createAndLink(unlinked)}
            >
              {busyKey === "all"
                ? "追加しています…"
                : "未結びつけの出力をすべて追加"}
            </button>
          )}
          {keys.map((key) => {
            const decl = declared.find((d) => d.key === key);
            const link = links.find((l) => l.key === key);
            const sheet =
              link && link.deckId === deckId
                ? worksheets.sheets.find((s) => s.id === link.worksheetId)
                : undefined;
            const field = sheet?.fields.find((f) => f.id === link?.fieldId);
            const missing =
              !!link &&
              (!decl || !field || !embedTypeFitsField(decl.type, field));
            const title = decl
              ? `${decl.label}（${embedTypeLabel(decl.type)}）`
              : key;
            return (
              <div key={key} className="embed-output-row">
                <span>{title}</span>
                {link && !missing ? (
                  <>
                    <span className="embed-output-linked">
                      保存先：{sheet?.title}／{field?.label}
                    </span>
                    <button
                      type="button"
                      className="button outline"
                      onClick={() => unlink(key)}
                    >
                      結びつけを外す
                    </button>
                  </>
                ) : link ? (
                  <>
                    <span className="embed-output-missing" role="alert">
                      回答欄が見つかりません。保存されません。
                    </span>
                    <button
                      type="button"
                      className="button outline"
                      onClick={() => unlink(key)}
                    >
                      結びつけを外す
                    </button>
                  </>
                ) : decl ? (
                  <>
                    <button
                      type="button"
                      className="button outline"
                      disabled={!!busyKey || !target}
                      onClick={() => void createAndLink([decl])}
                    >
                      {busyKey === decl.key
                        ? "追加しています…"
                        : "回答欄を追加して結びつける"}
                    </button>
                    {embedDeclNeedsSetup(decl) && (
                      <span className="embed-panel-note">
                        選択肢や項目は仮のものが入ります。アプリが送る内容に合わせて、ワークシートで編集してください。
                      </span>
                    )}
                  </>
                ) : null}
              </div>
            );
          })}
          {links.length > 0 && (
            <p className="embed-panel-note">
              結びつけを外しても、作った回答欄はワークシートに残ります（削除はワークシートの編集から行えます）。
            </p>
          )}
          {error && (
            <p className="embed-output-missing" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <label className="embed-keep-state">
        <input
          type="checkbox"
          checked={embed.keepState === true}
          onChange={(event) => {
            const { keepState: _old, ...base } = embed;
            onChange({
              embed: event.target.checked ? { ...base, keepState: true } : base,
            });
          }}
        />
        途中状態を保存する
      </label>
      <p className="embed-panel-note">
        オンにすると、対応したアプリの入力の途中を生徒ごとに保存し、ページを移って戻っても続きから使えます。保存した途中状態は、授業コンソールの「学びの記録」で生徒ごとに見るだけで開けます。生徒の画面には「このアプリの入力は保存され、先生も見ることができます」と表示されます。
      </p>
    </div>
  );
}
