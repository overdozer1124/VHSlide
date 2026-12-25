import { useState } from "react";
import {
  createFieldQuestion,
  createSurveyQuestion,
  type NewQuestion,
} from "./questionDesk";
import { useWorksheets } from "./WorksheetContext";

type Source = "survey" | "field";
type Category = NewQuestion["category"];

const CATEGORY_LABELS: Record<Category, string> = {
  single: "一つ選ぶ",
  multiple: "複数選ぶ",
  text: "自由記述",
  drawing: "手描き",
};

const DIFFERENCES: Record<Source, string[]> = {
  survey: [
    "受付期間（下書き／受付中／終了）を切り替えられます",
    "集計グラフ・結果スライド・CSV保存が使えます",
    "作品のバックアップには含まれません",
    "手描きは作れません",
  ],
  field: [
    "スライドに置いて、その場で答えられます",
    "作品のバックアップに含まれます",
    "手描きも作れます",
    "受付は、置いたワークシートの受付状態に連動します",
  ],
};

/**
 * Stage 4 (plan A): one creation doorway for questions. Behind it,
 * the existing two systems are used as they are — a question made as
 * a survey is stored as a survey, and one made as a response field
 * is stored as a worksheet field. The differences are shown before
 * creating, and the two cannot be converted into each other later.
 */
export function QuestionCreate({ deckId }: { deckId: string }) {
  const ctx = useWorksheets();
  const [source, setSource] = useState<Source>("survey");
  const [category, setCategory] = useState<Category>("single");
  const [title, setTitle] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [sheetId, setSheetId] = useState("");
  const [sheetTitle, setSheetTitle] = useState("新しいワークシート");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const sheets = ctx.sheets;
  const choice = category === "single" || category === "multiple";
  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit =
    !busy &&
    title.trim().length > 0 &&
    (!choice || cleanOptions.length >= 2) &&
    (source === "survey" || sheetId !== "" || sheetTitle.trim().length > 0);

  function pickCategory(next: Category) {
    setCategory(next);
    // Surveys cannot be drawn on; move the doorway to fields instead
    // of silently changing the question type.
    if (next === "drawing" && source === "survey") setSource("field");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit || !deckId) return;
    setBusy(true);
    setError("");
    setMessage("");
    const input: NewQuestion = {
      title: title.trim(),
      category,
      options: cleanOptions,
    };
    try {
      if (source === "survey") {
        await createSurveyQuestion(deckId, input);
        setMessage(
          "アンケートを下書きで作成しました。受付の開始やスライドへの配置は「アンケート」の画面から行えます。",
        );
      } else {
        const worksheets = await createFieldQuestion(
          deckId,
          sheetId || null,
          sheetTitle.trim(),
          input,
        );
        ctx.update(worksheets);
        setMessage(
          "回答欄を追加しました。スライドへの配置や受付の開始は「ワークシート」の画面から行えます。",
        );
      }
      setTitle("");
      setOptions(["", ""]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="question-create" onSubmit={submit}>
      <p>
        設問の作り方を選んで作ります。作った後は、アンケートと回答欄を相互に変換することはできません。
      </p>
      <fieldset>
        <legend>作り方</legend>
        {(Object.keys(DIFFERENCES) as Source[]).map((value) => (
          <label key={value} className="question-create-source">
            <input
              type="radio"
              name="question-source"
              value={value}
              checked={source === value}
              onChange={() => setSource(value)}
            />
            {value === "survey" ? "アンケートとして作る" : "回答欄として作る"}
          </label>
        ))}
        <ul className="question-create-differences">
          {DIFFERENCES[source].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </fieldset>
      <label>
        回答形式
        <select
          aria-label="回答形式"
          value={category}
          onChange={(e) => pickCategory(e.target.value as Category)}
        >
          {(Object.keys(CATEGORY_LABELS) as Category[]).map((value) => (
            <option key={value} value={value}>
              {CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
      {category === "drawing" && (
        <p>手描きは回答欄でのみ作れるため、作り方は「回答欄」になっています。</p>
      )}
      <label>
        質問
        <textarea
          aria-label="質問"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
          disabled={busy}
        />
      </label>
      {choice && (
        <fieldset>
          <legend>選択肢</legend>
          {options.map((option, i) => (
            <label key={i}>
              選択肢{i + 1}
              <input
                aria-label={`選択肢${i + 1}`}
                value={option}
                onChange={(e) =>
                  setOptions((current) =>
                    current.map((o, j) => (j === i ? e.target.value : o)),
                  )
                }
                disabled={busy}
              />
            </label>
          ))}
          <button
            type="button"
            className="button outline"
            disabled={busy}
            onClick={() => setOptions((current) => [...current, ""])}
          >
            選択肢を増やす
          </button>
        </fieldset>
      )}
      {source === "field" && (
        <>
          <label>
            入れるワークシート
            <select
              aria-label="入れるワークシート"
              value={sheetId}
              onChange={(e) => setSheetId(e.target.value)}
            >
              <option value="">新しいワークシートを作る</option>
              {sheets.map((sheet) => (
                <option key={sheet.id} value={sheet.id}>
                  {sheet.title}
                </option>
              ))}
            </select>
          </label>
          {sheetId === "" && (
            <label>
              ワークシート名
              <input
                aria-label="ワークシート名"
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                disabled={busy}
              />
            </label>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button type="submit" className="button primary" disabled={!canSubmit}>
        {source === "survey" ? "アンケートを作成" : "回答欄を作成"}
      </button>
    </form>
  );
}
