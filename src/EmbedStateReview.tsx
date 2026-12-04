import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AppWindow } from "lucide-react";
import { api } from "./cloud";
import type { Deck, Element } from "./model";
import { embedHostName } from "./embedBinding";
import type { EmbedStateMeta } from "./embedStates";
import { SlideEmbed } from "./SlideEmbed";

/**
 * 授業コンソール（docs/embed-apps.md 第2段階、先生が生徒の途中状態を見る）。
 * 途中状態の保存を有効にした埋め込みアプリ（keepState）について、選んだ
 * 生徒の「途中状態あり（最終保存時刻）」を出し、「アプリで見る」でその
 * アプリを大きく開く。開いたアプリには role "reviewer"・readonly true・
 * その生徒の値と途中状態・subject.name を渡し、アプリからの保存は受け付けない。
 * アプリの名前や内容には依存しない。
 */
export type EmbedStateApp = {
  element: Element;
  slideTitle: string;
};

/** 作品の中で、途中状態の保存を有効にした埋め込みアプリ。 */
export function keepStateApps(workbook: Deck | undefined): EmbedStateApp[] {
  if (!workbook) return [];
  return workbook.slides.flatMap((slide) =>
    slide.elements
      .filter((e) => e.embed?.url && e.embed.keepState === true)
      .map((element) => ({ element, slideTitle: slide.title })),
  );
}

function timeText(ms: number) {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function appLabel(app: EmbedStateApp, index: number) {
  const host = embedHostName(app.element.embed!.url) || "Webアプリ";
  return `${app.slideTitle || `スライド${index + 1}`}のアプリ（${host}）`;
}

export function EmbedStatesForStudent({
  deckId,
  apps,
  respondentId,
  name,
}: {
  deckId: string;
  apps: EmbedStateApp[];
  respondentId: string;
  name: string;
}) {
  const [states, setStates] = useState<EmbedStateMeta[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<{
    app: EmbedStateApp;
    state: string | null;
  } | null>(null);
  const [loading, setLoading] = useState("");
  const appKey = apps.map((a) => a.element.id).join(",");

  useEffect(() => {
    if (!apps.length) return;
    let stopped = false;
    const load = () =>
      api<{ states: EmbedStateMeta[] }>(`/api/decks/${deckId}/embed-states`)
        .then((r) => {
          if (stopped) return;
          setStates(r.states);
          setError("");
        })
        .catch(() => {
          if (!stopped) setError("アプリの途中状態を読み込めませんでした。");
        });
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [deckId, appKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!apps.length) return null;

  async function view(app: EmbedStateApp) {
    setLoading(app.element.id);
    setError("");
    try {
      const r = await api<{ state: string | null }>(
        `/api/decks/${deckId}/embed-states/${encodeURIComponent(app.element.id)}?respondent=${encodeURIComponent(respondentId)}`,
      );
      setOpen({ app, state: typeof r.state === "string" ? r.state : null });
    } catch {
      setError("アプリの途中状態を読み込めませんでした。");
    } finally {
      setLoading("");
    }
  }

  return (
    <section className="record-embed-states" aria-label="アプリの途中状態">
      <h4>アプリの途中状態</h4>
      {error && (
        <p className="record-error" role="alert">
          {error}
        </p>
      )}
      <ul>
        {apps.map((app, index) => {
          const meta = states?.find(
            (s) =>
              s.element === app.element.id && s.respondentId === respondentId,
          );
          return (
            <li key={app.element.id} data-embed-state-app={app.element.id}>
              <AppWindow size={14} aria-hidden="true" />
              <span>{appLabel(app, index)}</span>
              <span className="record-embed-state-status">
                {states === null
                  ? "読み込んでいます…"
                  : meta
                    ? `途中状態あり（最終保存 ${timeText(meta.updated)}）`
                    : "途中状態なし"}
              </span>
              <button
                type="button"
                disabled={loading === app.element.id}
                onClick={() => void view(app)}
              >
                アプリで見る
              </button>
            </li>
          );
        })}
      </ul>
      {open &&
        createPortal(
          <div
            className="embed-review"
            role="dialog"
            aria-modal="true"
            aria-label={`${name}さんのアプリの状態（見るだけ）`}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(null);
            }}
          >
            <div className="embed-review-dialog">
              <div className="embed-review-head">
                <strong>{name}さんのアプリの状態（見るだけ）</strong>
                <span>
                  {open.state === null
                    ? "途中状態はまだ保存されていません"
                    : "ここでの操作は保存されません"}
                </span>
                <button type="button" onClick={() => setOpen(null)}>
                  閉じる
                </button>
              </div>
              <div className="embed-review-body">
                <SlideEmbed
                  element={open.app.element}
                  interactive
                  review={{ respondentId, name, state: open.state }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
