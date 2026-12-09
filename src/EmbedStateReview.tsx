import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./cloud";
import type { Deck, Element } from "./model";
import { embedHostName } from "./embedBinding";
import type { EmbedShare, EmbedStateMeta } from "./embedStates";
import { SlideEmbed } from "./SlideEmbed";
import { LazyTile } from "./EmbedShareGallery";

/**
 * 授業コンソール（docs/embed-apps.md の第2段階、先生が生徒の途中状態を見る）。
 * 見る場所は「生徒のスライド」：アプリのあるスライドを開くと、途中状態の
 * 保存を有効にしたアプリ（keepState）について、生徒全員のアプリ画面が
 * タイルで一覧でき（ライブ更新）、「アプリで見る」で大きく開ける。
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

type TileState = { updated: number; state: string | null };

/**
 * 1つのアプリについて、生徒全員のアプリ画面をタイルで一覧する。
 * 親が定期的に読み直すメタ情報（最終保存時刻）を見て、変わった
 * 生徒の途中状態だけを取り直してアプリへ渡し直す（ライブ更新）。
 * タイルは画面に入ってからアプリを起動する。
 */
function EmbedStateTiles({
  deckId,
  app,
  rows,
  onOpen,
}: {
  deckId: string;
  app: EmbedStateApp;
  rows: EmbedStateMeta[];
  onOpen: (meta: EmbedStateMeta) => void;
}) {
  const [cache, setCache] = useState<Map<string, TileState>>(new Map());
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const fetchingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const meta of rows) {
      const key = meta.respondentId;
      const held = cacheRef.current.get(key);
      if (held && held.updated === meta.updated) continue;
      const flightKey = `${key}:${meta.updated}`;
      if (fetchingRef.current.has(flightKey)) continue;
      fetchingRef.current.add(flightKey);
      api<{ state: string | null }>(
        `/api/decks/${deckId}/embed-states/${encodeURIComponent(app.element.id)}?respondent=${encodeURIComponent(key)}`,
      )
        .then((r) => {
          setCache((prev) => {
            const next = new Map(prev);
            next.set(key, {
              updated: meta.updated,
              state: typeof r.state === "string" ? r.state : null,
            });
            return next;
          });
        })
        .catch(() => {})
        .finally(() => fetchingRef.current.delete(flightKey));
    }
  }, [rows, deckId, app.element.id]);

  return (
    <div className="console-embed-grid">
      {rows.map((meta) => {
        const held = cache.get(meta.respondentId);
        return (
          <div
            key={meta.respondentId}
            className="embed-share-tile"
            data-embed-state-app={app.element.id}
            data-embed-state-student={meta.respondentId}
          >
            <div className="embed-share-tile-head console-embed-tile-head">
              <strong>{meta.name ?? "生徒"}さん</strong>
              <span className="console-embed-state-status">
                途中状態あり（最終保存 {timeText(meta.updated)}）
              </span>
              <button type="button" onClick={() => onOpen(meta)}>
                アプリで見る
              </button>
            </div>
            <LazyTile>
              {held ? (
                <SlideEmbed
                  element={app.element}
                  interactive
                  review={{
                    respondentId: meta.respondentId,
                    name: meta.name ?? "生徒",
                    state: held.state,
                  }}
                />
              ) : (
                <p className="console-note">読み込んでいます…</p>
              )}
            </LazyTile>
          </div>
        );
      })}
    </div>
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
  const [shares, setShares] = useState<Map<string, boolean>>(new Map());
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
      Promise.all([
        api<{ states: EmbedStateMeta[] }>(`/api/decks/${deckId}/embed-states`),
        api<{ shares: EmbedShare[] }>(`/api/decks/${deckId}/embed-shares`),
      ])
        .then(([statesResult, sharesResult]) => {
          if (stopped) return;
          setStates(statesResult.states);
          setShares(
            new Map(sharesResult.shares.map((s) => [s.element, s.names])),
          );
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

  // 共有の開始・停止と、名前表示の切り替え（サーバー側に保存される）。
  const setShare = (app: EmbedStateApp, shared: boolean, names: boolean) => {
    api<{ shared: boolean; names: boolean }>(
      `/api/decks/${deckId}/embed-shares/${encodeURIComponent(app.element.id)}`,
      {
        method: "POST",
        body: JSON.stringify({ shared, names }),
      },
    )
      .then((r) => {
        setShares((prev) => {
          const next = new Map(prev);
          if (r.shared) next.set(app.element.id, r.names);
          else next.delete(app.element.id);
          return next;
        });
        setError("");
      })
      .catch(() => setError("共有の設定を変えられませんでした。"));
  };

  if (!apps.length) return null;
  const totalRows = apps.reduce(
    (n, app) =>
      n + (states ?? []).filter((s) => s.element === app.element.id).length,
    0,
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
      ) : (
        <>
          {totalRows === 0 && (
            <p className="console-note">
              まだ途中状態は保存されていません。生徒がアプリを操作すると、ここに出ます。
            </p>
          )}
          {apps.map((app, index) => {
            const appRows = (states ?? []).filter(
              (s) => s.element === app.element.id,
            );
            const shareNames = shares.get(app.element.id);
            const isShared = shareNames !== undefined;
            return (
              <div
                key={app.element.id}
                className="console-embed-app"
                data-embed-share-app={app.element.id}
              >
                <div className="console-embed-share-controls">
                  {apps.length > 1 && <span>{appLabel(app, index)}</span>}
                  {isShared ? (
                    <>
                      <span className="console-embed-share-on">
                        生徒に共有中{shareNames ? "（名前つき）" : "（名前なし）"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setShare(app, true, !(shareNames ?? true))
                        }
                      >
                        {shareNames ? "名前を隠す" : "名前を表示する"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShare(app, false, true)}
                      >
                        共有を止める
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShare(app, true, true)}
                    >
                      生徒に共有する
                    </button>
                  )}
                </div>
                {appRows.length > 0 && (
                  <EmbedStateTiles
                    deckId={deckId}
                    app={app}
                    rows={appRows}
                    onOpen={(meta) =>
                      setOpen({
                        app,
                        respondentId: meta.respondentId,
                        name: meta.name ?? "生徒",
                      })
                    }
                  />
                )}
              </div>
            );
          })}
        </>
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
