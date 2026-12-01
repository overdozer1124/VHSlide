import { useAnswers } from "./AnswerStore";
import { ConsoleGuide } from "./ConsoleGuide";
import { ActivityStatusChip } from "./ActivityStatusChip";
import { SurveyAnswerForm } from "./SurveyAnswerForm";
import { useActivityPanel } from "./ActivitiesPanel";
import type { SurveySlideData } from "./SurveySlideContext";
import { useEffect, useRef, useState } from "react";
import { api } from "./cloud";
import { usePageVisible } from "./usePageVisible";
import type { SurveyKind, SurveyView } from "./surveys";
import type { FormDraft, SurveyDefinition } from "./formEditing";

type Props = {
  deckId?: string;
  userId?: string;
  host: boolean;
  onEmbed?: (survey: SurveyView) => void;
  onOpenConsole?: () => void;
  onData?: (data: SurveySlideData) => void;
  refreshToken?: number;
  pollActive?: boolean;
  blocked?: boolean;
  onFormSaved: (draft: FormDraft) => boolean;
};
export function SurveyPanel({
  deckId,
  userId,
  host,
  onEmbed,
  onOpenConsole,
  onData,
  refreshToken,
  pollActive,
  blocked,
  onFormSaved,
}: Props) {
  const answers = useAnswers();
  const activity = useActivityPanel();
  const open = activity.open && activity.active === "survey";
  const visible = usePageVisible();
  const close = activity.close;
  const [surveys, setSurveys] = useState<SurveyView[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    expected: SurveyDefinition;
  }>();
  const [question, setQuestion] = useState("");
  const [kind, setKind] = useState<SurveyKind>("single");
  const [options, setOptions] = useState(["", ""]);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const scope = `${deckId}:${userId}:${host}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const selected = surveys.find((s) => s.id === selectedId);
  const refreshVersion = useRef(0);
  useEffect(() => {
    setSurveys([]);
    setSelectedId("");
    setError("");
    setCreating(false);
    setEditing(undefined);
    setBusy(false);
    setDeleteId("");
    setMessage("");
  }, [scope]);
  useEffect(() => {
    if (!deckId || blocked || !visible) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const version = refreshVersion.current;
      try {
        const data = await api<{ surveys: SurveyView[] }>(
          `/api/decks/${deckId}/surveys`,
        );
        if (
          !stopped &&
          currentScope.current === scope &&
          version === refreshVersion.current
        ) {
          setSurveys(data.surveys);
          setError("");
        }
      } catch (e) {
        if (
          !stopped &&
          currentScope.current === scope &&
          version === refreshVersion.current
        ) {
          setSurveys([]);
          setError((e as Error).message);
        }
      } finally {
        if (!stopped)
          timer = setTimeout(
            () => void refresh(),
            open || pollActive ? 3000 : 30000,
          );
      }
    }
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [deckId, scope, open, blocked, refreshToken, pollActive, visible]);
  useEffect(() => {
    if (answers.saved?.kind === "survey") {
      ++refreshVersion.current;
      setSurveys(answers.saved.data.surveys);
    }
  }, [answers.saved]);
  useEffect(() => {
    answers.reconcile(
      "survey",
      surveys.map((s) => s.id),
    );
  }, [surveys]);
  function select(survey: SurveyView) {
    setSelectedId(survey.id);
    setCreating(false);
    setEditing(undefined);
    setDeleteId("");
    setMessage("");
    setError("");
  }
  useEffect(() => {
    if (
      !creating &&
      surveys.length &&
      !surveys.some((s) => s.id === selectedId)
    )
      select(surveys[0]);
  }, [creating, surveys, selectedId]);
  async function command(path: string, value: unknown, method = "POST") {
    if (!deckId || busy) return;
    const requestScope = scope;
    setBusy(true);
    setError("");
    setMessage("");
    ++refreshVersion.current;
    try {
      const data = await api<{ surveys: SurveyView[] }>(
        `/api/decks/${deckId}/surveys${path}`,
        {
          method,
          ...(method === "POST" ? { body: JSON.stringify(value) } : {}),
        },
      );
      if (currentScope.current !== requestScope) return;
      ++refreshVersion.current;
      setSurveys(data.surveys);
      setDeleteId("");
      if (path.endsWith("/edit") && editing && deckId) {
        const saved = data.surveys.find((item) => item.id === editing.id);
        if (saved) {
          const value = {
            question: saved.question,
            kind: saved.kind,
            options: saved.options,
          };
          if (
            !onFormSaved({
              kind: "survey",
              id: saved.id,
              deckId,
              elementId: "",
              expected: editing.expected,
              value,
            })
          )
            setError(
              "内容は保存されましたが、スライドのプレビュー更新を確認できませんでした。",
            );
        }
        setEditing(undefined);
        setMessage("アンケートの内容を保存しました。");
      } else if (path === "") {
        setCreating(false);
        setQuestion("");
        setOptions(["", ""]);
        if (data.surveys[0]) select(data.surveys[0]);
        setMessage(
          "下書きを作成しました。「受付を開始」で参加者に公開します。",
        );
      } else if (path.endsWith("/answer"))
        setMessage("回答を保存しました。受付中は変更できます。");
      else if (method === "DELETE") {
        setSelectedId("");
        setMessage("アンケートと回答を削除しました。");
      } else if (path.endsWith("/publish"))
        setMessage("集計の共有設定を更新しました。");
      else setMessage("受付状態を更新しました。");
    } catch (e) {
      if (currentScope.current === requestScope) setError((e as Error).message);
    } finally {
      if (currentScope.current === requestScope) setBusy(false);
    }
  }
  useEffect(() => {
    onData?.({ deckId, userId, surveys: blocked ? [] : surveys });
  }, [deckId, userId, surveys, blocked, onData]);
  if (!activity.open) return null;
  return (
    <>
      <p>
        {host
          ? "管理用の回答一覧・CSVはホスト専用です。連動グラフやホストが共有した回答スライドは参加者にも表示します。メールアドレスは共有しません。"
          : "回答者名・メールアドレスと回答内容はホストが確認します。ホストが共有した回答・氏名は他の参加者にも表示されます。メールアドレスは共有されません。"}
      </p>
      {host && <ConsoleGuide onOpenConsole={onOpenConsole} />}
      {!deckId ? (
        <p>
          アンケートはクラウドの作品で使えます。「クラウド」から作品を作成または開いて、参加者を招待してください。
        </p>
      ) : (
        <>
          <div className="survey-layout">
            <aside aria-label="アンケート一覧">
              {host && (
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => {
                    setCreating(true);
                    setEditing(undefined);
                    setSelectedId("");
                    setQuestion("");
                    setOptions(["", ""]);
                    setMessage("");
                  }}
                >
                  新しいアンケート
                </button>
              )}
              {!surveys.length && (
                <p>
                  {host
                    ? "質問を作成し、回答の受付を開始しましょう。"
                    : "現在、公開されているアンケートはありません。"}
                </p>
              )}
              {surveys.map((s) => (
                <button
                  key={s.id}
                  className={`survey-item ${selectedId === s.id ? "active" : ""}`}
                  disabled={busy}
                  onClick={() => select(s)}
                >
                  <strong>{s.question}</strong>
                  <ActivityStatusChip status={s.status} student={!host} />
                  <span>
                    {s.kind === "text"
                      ? "記述式"
                      : s.kind === "multiple"
                        ? "複数選択"
                        : "単一選択"}
                    {s.own ? " · 回答済み" : ""}
                  </span>
                </button>
              ))}
            </aside>
            <main>
              {(creating || editing) && host ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void (editing
                      ? command(`/${editing.id}/edit`, {
                          expected: editing.expected,
                          question,
                          options: kind === "text" ? [] : options,
                        })
                      : command("", { question, kind, options }));
                  }}
                >
                  <h3>{editing ? "アンケートを編集" : "新しいアンケート"}</h3>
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
                  <label>
                    回答形式
                    <select
                      value={kind}
                      aria-label="アンケートの回答形式"
                      onChange={(e) => setKind(e.target.value as SurveyKind)}
                      disabled={busy || !!editing}
                    >
                      <option value="single">選択式（1つ選ぶ）</option>
                      <option value="multiple">選択式（複数選ぶ）</option>
                      <option value="text">記述式</option>
                    </select>
                  </label>
                  {kind !== "text" && (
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
                              setOptions((o) =>
                                o.map((v, j) => (j === i ? e.target.value : v)),
                              )
                            }
                          />
                          <button
                            type="button"
                            className="button outline"
                            aria-label={`選択肢${i + 1}を削除`}
                            disabled={
                              options.length <= 2 ||
                              (!!editing && i < editing.expected.options.length)
                            }
                            onClick={() =>
                              setOptions((o) => o.filter((_, j) => j !== i))
                            }
                          >
                            削除
                          </button>
                        </div>
                      ))}
                      <button
                        className="button outline"
                        type="button"
                        disabled={options.length >= 10}
                        onClick={() => setOptions((o) => [...o, ""])}
                      >
                        選択肢を追加
                      </button>
                    </fieldset>
                  )}
                  <p>
                    {editing
                      ? "既存の回答を引き継ぎます。既存の選択肢は位置に対応しているため、削除や並べ替えはできません。"
                      : "1人1回答。受付中は自分の回答を変更できます。"}
                  </p>
                  <button className="button primary" disabled={busy}>
                    {editing ? "変更を保存" : "下書きを作成"}
                  </button>
                  {editing && (
                    <button
                      type="button"
                      className="button outline"
                      onClick={() => setEditing(undefined)}
                      disabled={busy}
                    >
                      キャンセル
                    </button>
                  )}
                </form>
              ) : selected ? (
                <>
                  <h3>{selected.question}</h3>
                  {host && (
                    <div className="survey-controls">
                      <button
                        className="button outline"
                        disabled={busy}
                        onClick={() => {
                          const expected = {
                            question: selected.question,
                            kind: selected.kind,
                            options: [...selected.options],
                          };
                          setQuestion(expected.question);
                          setKind(expected.kind);
                          setOptions([...expected.options]);
                          setEditing({ id: selected.id, expected });
                          setError("");
                          setMessage("");
                        }}
                      >
                        質問・選択肢を編集
                      </button>
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() =>
                          void command(`/${selected.id}/status`, {
                            status:
                              selected.status === "open" ? "closed" : "open",
                          })
                        }
                      >
                        {selected.status === "open"
                          ? "受付を終了"
                          : selected.status === "closed"
                            ? "受付を再開"
                            : "受付を開始"}
                      </button>
                      <button
                        className="button outline"
                        disabled={busy}
                        onClick={() => setDeleteId(selected.id)}
                      >
                        アンケートを削除
                      </button>
                    </div>
                  )}
                  {host && onEmbed && (
                    <div className="survey-embed-action">
                      <button
                        className="button primary"
                        disabled={busy || selected.status === "draft"}
                        onClick={() => {
                          try {
                            onEmbed(selected);
                            close();
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        このアンケートをスライドに配置
                      </button>
                      <p>
                        受付を開始したアンケートを、現在のページに配置します。質問と選択肢がスライドに表示され、参加者はその場で回答できます。
                      </p>
                    </div>
                  )}
                  {deleteId === selected.id && (
                    <div className="survey-delete">
                      <p>
                        このアンケートと全員の回答を削除します。元に戻せません。配置済みの質問や、挿入済みの結果スライドは残ります。
                      </p>
                      <button
                        className="button danger"
                        disabled={busy}
                        onClick={() =>
                          void command(`/${selected.id}`, {}, "DELETE")
                        }
                      >
                        回答ごと削除する
                      </button>
                      <button
                        className="button outline"
                        onClick={() => setDeleteId("")}
                      >
                        キャンセル
                      </button>
                    </div>
                  )}
                  {selected.status !== "draft" && (
                    <SurveyAnswerForm key={selected.id} survey={selected} />
                  )}

                </>
              ) : (
                <p>一覧からアンケートを選んでください。</p>
              )}
            </main>
          </div>
          <p className="survey-storage-note">
            質問と回答はクラウドに保存されます。JSONや完全バックアップには含まれません。回答結果はCSVで保存でき、集計結果はスライドへ挿入して残せます。
          </p>
        </>
      )}
      {error && (
        <p className="survey-error" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {busy && <p role="status">保存中…</p>}
    </>
  );
}
