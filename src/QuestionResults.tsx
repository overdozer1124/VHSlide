import { useEffect, useRef, useState } from "react";
import { api } from "./cloud";
import { drawingFlatSrc } from "./drawingScene";
import type { Recipient } from "./preSharing";
import {
  fieldResponses,
  listQuestions,
  outOfRangeRespondents,
  shuffledByHash,
  type QuestionRef,
} from "./questionDesk";
import type { SurveyResponse, SurveyView } from "./surveys";
import { surveyAnswerText } from "./surveyCsv";
import { useActivityPanel } from "./ActivitiesPanel";
import { useWorksheets } from "./WorksheetContext";
import { worksheetValueText } from "./worksheetCsv";
import type { WorksheetField, WorksheetResponse } from "./worksheets";

/** Renders a drawing answer's flattened preview once it nears view. */
function LazyDrawing({ value, label }: { value: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const flat = visible ? drawingFlatSrc(value) : null;
  return (
    <div ref={ref} className="question-drawing-tile">
      {flat ? (
        <img src={flat} alt={label} loading="lazy" />
      ) : (
        <span>{visible ? "（画像なし）" : "…"}</span>
      )}
    </div>
  );
}

function ChoiceBars({
  options,
  count,
  counts,
  multiple,
}: {
  options: string[];
  count: number;
  counts: number[];
  multiple: boolean;
}) {
  return (
    <>
      <p>
        {multiple
          ? "複数選択のため、割合の合計が100%を超える場合があります。"
          : "回答者に対する割合です。"}
      </p>
      {options.map((option, i) => (
        <div className="survey-result" key={i}>
          <span>{option}</span>
          <meter min={0} max={Math.max(1, count)} value={counts[i] ?? 0} />
          <strong>
            {counts[i] ?? 0}件 (
            {count ? Math.round(((counts[i] ?? 0) / count) * 100) : 0}%)
          </strong>
        </div>
      ))}
    </>
  );
}

function answerText(
  question: QuestionRef,
  survey: SurveyView | undefined,
  field: WorksheetField | undefined,
  response: WorksheetResponse | SurveyResponse,
): string {
  if (question.source === "survey" && survey)
    return surveyAnswerText(survey, response as SurveyResponse);
  if (!field) return "";
  return worksheetValueText(field, (response as WorksheetResponse).values);
}

function drawingValue(
  question: QuestionRef,
  response: WorksheetResponse | SurveyResponse,
): string | null {
  // Only drawing questions hold an image; a text answer is a string too.
  if (question.source !== "field" || question.category !== "drawing")
    return null;
  const value = (response as WorksheetResponse).values[question.id];
  return typeof value === "string" && value ? value : null;
}

/**
 * Stage 3: one viewer for every question in the deck. Pick a survey
 * or a worksheet field, then switch between "一人ずつ" (per person)
 * and "集計" (aggregate). Aggregates reuse the server-computed
 * summaries/results so the numbers match the existing survey graphs
 * and CSVs. Aggregate lists never show names and are shuffled so
 * position cannot identify a respondent.
 */
export function QuestionResults({ deckId }: { deckId: string }) {
  const ctx = useWorksheets();
  const panel = useActivityPanel();
  const viewing = panel.open && panel.active === "results";
  const [surveys, setSurveys] = useState<SurveyView[]>([]);
  const [participants, setParticipants] = useState<number | null>(null);
  const [selectedKey, setSelectedKey] = useState("");
  const [mode, setMode] = useState<"person" | "aggregate">("aggregate");
  const [showNames, setShowNames] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    if (!deckId) return;
    setRefreshing(true);
    try {
      const [surveyData, recipientData] = await Promise.all([
        api<{ surveys: SurveyView[] }>(`/api/decks/${deckId}/surveys`),
        api<{ recipients: Recipient[] }>(
          `/api/decks/${deckId}/recipients`,
        ).catch(() => null),
      ]);
      setSurveys(surveyData.surveys);
      if (recipientData) setParticipants(recipientData.recipients.length);
      await ctx.refresh();
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    if (viewing) void refreshRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewing, deckId]);

  const questions = listQuestions(ctx.sheets, surveys);
  const question =
    questions.find((q) => q.key === selectedKey) ?? questions[0];
  useEffect(() => {
    if (question && question.key !== selectedKey) setSelectedKey(question.key);
  }, [question, selectedKey]);

  const survey =
    question?.source === "survey"
      ? surveys.find((s) => s.id === question.id)
      : undefined;
  const sheet =
    question?.source === "field"
      ? ctx.sheets.find((s) => s.id === question.sheetId)
      : undefined;
  const field =
    question?.source === "field" && sheet
      ? sheet.fields.find((f) => f.id === question.id)
      : undefined;

  // Per-question data, normalized across the two systems.
  let respondentCount = 0;
  let choiceCounts: number[] | null = null;
  let outOfRange = 0;
  let personRows: (WorksheetResponse | SurveyResponse)[] = [];
  let textAnswers: { key: string; text: string }[] = [];
  let drawingAnswers: { key: string; value: string }[] = [];
  let checkbox: { count: number; checked: number } | null = null;
  if (question && survey?.results) {
    respondentCount = survey.results.count;
    choiceCounts = survey.results.counts;
    personRows = survey.results.responses ?? [];
    outOfRange = outOfRangeRespondents(
      question.options,
      personRows.map((r) => (r as SurveyResponse).choices),
    );
    textAnswers = survey.results.texts.map((text, i) => ({
      key: `text-${i}`,
      text,
    }));
  } else if (question && sheet && field) {
    const responses = fieldResponses(sheet, field.id);
    personRows = responses;
    const summary = sheet.summaries?.[field.id];
    if (summary) {
      respondentCount = summary.count;
      choiceCounts = summary.counts;
    } else respondentCount = responses.length;
    outOfRange = outOfRangeRespondents(
      question.options,
      responses.map((r) =>
        Array.isArray(r.values[field.id])
          ? (r.values[field.id] as (number | null)[]).filter(
              (v): v is number => typeof v === "number",
            )
          : undefined,
      ),
    );
    textAnswers = responses
      .map((r) => ({
        key: r.respondentId,
        text:
          typeof r.values[field.id] === "string"
            ? (r.values[field.id] as string)
            : "",
      }))
      .filter((a) => a.text);
    drawingAnswers = responses
      .map((r) => ({
        key: r.respondentId,
        value:
          typeof r.values[field.id] === "string"
            ? (r.values[field.id] as string)
            : "",
      }))
      .filter((a) => a.value);
    if (field.kind === "checkbox") {
      const answered = responses.filter(
        (r) => typeof r.values[field.id] === "boolean",
      );
      checkbox = {
        count: answered.length,
        checked: answered.filter((r) => r.values[field.id] === true).length,
      };
      respondentCount = answered.length;
    }
  }
  const unanswered =
    participants !== null && participants > respondentCount
      ? participants - respondentCount
      : null;

  return (
    <div className="question-results">
      <p>
        アンケートとワークシートの回答欄を、設問ごとにまとめて確認できます。集計では名前は出ません。
      </p>
      {error && <p role="alert">{error}</p>}
      {!questions.length ? (
        <p>この作品には、まだアンケートや回答欄がありません。</p>
      ) : (
        <>
          <div className="question-results-controls">
            <label>
              設問
              <select
                aria-label="設問を選ぶ"
                value={question?.key ?? ""}
                onChange={(e) => setSelectedKey(e.target.value)}
              >
                <optgroup label="アンケート">
                  {questions
                    .filter((q) => q.source === "survey")
                    .map((q) => (
                      <option key={q.key} value={q.key}>
                        {q.title}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="ワークシートの回答欄">
                  {questions
                    .filter((q) => q.source === "field")
                    .map((q) => (
                      <option key={q.key} value={q.key}>
                        {q.sheetTitle}：{q.title}
                      </option>
                    ))}
                </optgroup>
              </select>
            </label>
            <div
              className="question-results-modes"
              role="group"
              aria-label="見方"
            >
              <button
                type="button"
                className="button outline"
                aria-pressed={mode === "aggregate"}
                disabled={mode === "aggregate"}
                onClick={() => setMode("aggregate")}
              >
                集計
              </button>
              <button
                type="button"
                className="button outline"
                aria-pressed={mode === "person"}
                disabled={mode === "person"}
                onClick={() => setMode("person")}
              >
                一人ずつ
              </button>
            </div>
            <button
              type="button"
              className="button outline"
              disabled={refreshing}
              onClick={() => void refresh()}
            >
              最新の状態にする
            </button>
          </div>
          {question && (
            <section aria-label="回答の確認">
              <h3>
                {question.title}
                <small>
                  {question.source === "survey"
                    ? "アンケート"
                    : `回答欄（${question.sheetTitle}）`}
                </small>
              </h3>
              <p>
                {respondentCount}人が回答
                {unanswered !== null &&
                  `／参加者${participants}人・未回答${unanswered}人`}
              </p>
              {mode === "person" ? (
                <>
                  <label className="question-results-names">
                    <input
                      type="checkbox"
                      checked={showNames}
                      onChange={(e) => setShowNames(e.target.checked)}
                    />
                    名前を表示する（投影中は外すと安全です）
                  </label>
                  {!personRows.length ? (
                    <p>まだ回答がありません。</p>
                  ) : (
                    <ol className="question-person-list">
                      {personRows.map((response, i) => {
                        const drawing = drawingValue(question, response);
                        return (
                          <li key={response.respondentId}>
                            <strong>
                              {showNames ? response.name : `回答者${i + 1}`}
                            </strong>
                            {drawing ? (
                              <LazyDrawing
                                value={drawing}
                                label={`${question.title}の回答`}
                              />
                            ) : (
                              <span>{answerText(question, survey, field, response)}</span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </>
              ) : (
                <>
                  {question.category === "single" ||
                  question.category === "multiple" ? (
                    choiceCounts ? (
                      <ChoiceBars
                        options={question.options}
                        count={respondentCount}
                        counts={choiceCounts}
                        multiple={question.category === "multiple"}
                      />
                    ) : (
                      <p>まだ回答がありません。</p>
                    )
                  ) : question.category === "drawing" ? (
                    drawingAnswers.length ? (
                      <div className="question-drawing-grid">
                        {shuffledByHash(
                          drawingAnswers,
                          question.key,
                          (a) => a.key,
                        ).map((answer) => (
                          <LazyDrawing
                            key={answer.key}
                            value={answer.value}
                            label={`${question.title}の回答`}
                          />
                        ))}
                      </div>
                    ) : (
                      <p>まだ回答がありません。</p>
                    )
                  ) : question.category === "text" ? (
                    textAnswers.length ? (
                      <ol className="question-text-list">
                        {shuffledByHash(
                          textAnswers,
                          question.key,
                          (a) => a.key,
                        ).map((answer) => (
                          <li key={answer.key}>{answer.text}</li>
                        ))}
                      </ol>
                    ) : (
                      <p>まだ回答がありません。</p>
                    )
                  ) : checkbox ? (
                    <ChoiceBars
                      options={["チェックした"]}
                      count={checkbox.count}
                      counts={[checkbox.checked]}
                      multiple={false}
                    />
                  ) : textAnswers.length || personRows.length ? (
                    <ol className="question-text-list">
                      {shuffledByHash(
                        personRows,
                        question.key,
                        (r) => r.respondentId,
                      ).map((response) => (
                        <li key={response.respondentId}>
                          {answerText(question, survey, field, response)}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p>まだ回答がありません。</p>
                  )}
                  {outOfRange > 0 && (
                    <p>
                      現在の選択肢にない回答が{outOfRange}
                      件あります（選択肢の変更前に選ばれたものです）。
                    </p>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
