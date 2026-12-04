import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AppWindow } from "lucide-react";
import { api } from "./cloud";
import type { Deck, Element } from "./model";
import { embedHostName } from "./embedBinding";
import type { EmbedStateMeta } from "./embedStates";
import { SlideEmbed } from "./SlideEmbed";

/**
 * 授業コンソール（docs/embed-apps.md の第2段階、先生が生徒の途中状態を見る）。
 * 見る場所は「生徒のスライド」：アプリのあるスライドを開くと、途中状態の
 * 保存を有効にしたアプリ（keepState）について、生徒ごとに「途中状態あり
 * （最終保存時刻）」が出て、「アプリで見る」でそのアプリを大きく開ける。
 * 開いたアプリには role "reviewer"・readonly true・その生徒の値と途中状態・
 * subject.name を渡し、アプリからの保存は受け付けない。
 * アプリの名前や内容には依存しない。
 */
export type EmbedStateApp = {
  element: Element;
  slideId: string;
  slideTitle: string;
};

/** 作品の中で、途中状態の保存を有効にした埋め込みアプリ。 */
export function keepStateApps(workbook: Deck | undefined): EmbedStateApp[] {
  if (!workbook) return [];
  return workbook.slides.flatMap((slide) =>
    slide.elements
      .filter((e) => e.embed?.url && e.embed.keepState === true)
      .map((element) => ({ element, slideId: slide.id, slideTitle: slide.title })),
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

/**
 * 1人の生徒の途中状態を、見るだけ表示で大きく開く。
 * 開いたときにその生徒の途中状態を取りに行き、届いてからアプリを出す。
 */
export function EmbedStateViewer({
  deckId,
  app,
  respondentId,
  name,
  onClose,
}: {
  deckId: string;
  app: EmbedStateApp;
  respondentId: string;
  name: string;
  onClose: () => void;
}) {
  const [state, setState] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    api<{ state: string | null }>(
      `/api/decks/${deckId}/embed-states/${encodeURIComponent(app.element.id)}?respondent=${encodeURIComponent(respondentId)}`,
    )
      .then((r) => {
        if (!stopped) setState(typeof r.state === "string" ? r.state : null);
      })
      .catch(() => {
        if (!stopped) setFailed(true);
      });
    return () => {
      stopped = true;
    };
  }, [deckId, app.element.id, respondentId]);
  return createPortal(
    <div
      className="embed-review"
      role="dialog"
      aria-modal="true"
      aria-label={`${name}さんのアプリの状態（見るだけ）`}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="embed-review-dialog">
        <div className="embed-review-head">
          <strong>{name}さんのアプリの状態（見るだけ）</strong>
          <span>
            {failed
              ? "途中状態を読み込めませんでした"
              : state === undefined
                ? "読み込んでいます…"
                : state === null
                  ? "途中状態はまだ保存されていません"
                  : "ここでの操作は保存されません"}
          </span>
          <button type="button" onClick={onClose}>
            閉じる
          </button>
        </div>
        <div className="embed-review-body">
          {state !== undefined && !failed && (
            <SlideEmbed
              element={app.element}
              interactive
              review={{ respondentId, name, state }}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * 「生徒のスライド」に出す、そのスライドのアプリの途中状態の一覧。
 * 途中状態が保存されている生徒だけを、アプリごとに並べる。
 */
export function EmbedStatesForSlide({
  deckId,
  apps,
}: {
  deckId: string;
  apps: EmbedStateApp[];
}) {
  const [states, setStates] = useState<EmbedStateMeta[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<{
    app: EmbedStateApp;
    respondentId: string;
    name: string;
  } | null>(null);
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
  const rows = apps.flatMap((app, index) =>
    (states ?? [])
      .filter((s) => s.element === app.element.id)
      .map((meta) => ({ app, index, meta })),
  );
  return (
    <section className="console-embed-states" aria-label="アプリの途中状態">
      <h4>アプリの途中状態</h4>
      {error && (
        <p className="console-note" role="alert">
          {error}
        </p>
      )}
      {states === null ? (
        <p className="console-note">読み込んでいます…</p>
      ) : rows.length === 0 ? (
        <p className="console-note">
          まだ途中状態は保存されていません。生徒がアプリを操作すると、ここに出ます。
        </p>
      ) : (
        <ul>
          {rows.map(({ app, index, meta }) => (
            <li
              key={`${app.element.id}:${meta.respondentId}`}
              data-embed-state-app={app.element.id}
              data-embed-state-student={meta.respondentId}
            >
              <AppWindow size={14} aria-hidden="true" />
              <span>{meta.name ?? "生徒"}さん</span>
              {apps.length > 1 && <span>{appLabel(app, index)}</span>}
              <span className="console-embed-state-status">
                途中状態あり（最終保存 {timeText(meta.updated)}）
              </span>
              <button
                type="button"
                onClick={() =>
                  setOpen({
                    app,
                    respondentId: meta.respondentId,
                    name: meta.name ?? "生徒",
                  })
                }
              >
                アプリで見る
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <EmbedStateViewer
          deckId={deckId}
          app={open.app}
          respondentId={open.respondentId}
          name={open.name}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
