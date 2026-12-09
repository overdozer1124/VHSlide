import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "./cloud";
import type { Element } from "./model";
import type { EmbedShare, EmbedStateMeta } from "./embedStates";
import { SlideEmbed } from "./SlideEmbed";
import { useWorksheets } from "./WorksheetContext";

/**
 * 途中状態の「生徒への一覧共有」（0.188.0、docs/embed-apps.md 9.2）。
 * 先生がアプリごとに共有を有効にすると、その作品の参加者は全員の
 * アプリ画面を「見るだけ」で一覧できる。共有の設定はサーバー側
 * （embed_shares）が持ち、名前を隠す設定ではサーバー応答に実名も
 * 本人のIDも含まれない（不透明キーで届く）。
 * 一覧は定期的に読み直し、変わった生徒の状態だけを取り直して
 * アプリへ渡し直す（ライブ更新）。タイルは画面に入ってから起動する。
 */

const POLL_MS = 8000;

async function loadShares(deckId: string): Promise<EmbedShare[]> {
  const r = await api<{ shares: EmbedShare[] }>(
    `/api/decks/${deckId}/embed-shares`,
  );
  return r.shares ?? [];
}

/** そのアプリ要素が「生徒に共有中」かを定期的に確かめる（生徒側の入口用）。 */
export function useEmbedShared(
  deckId: string,
  elementId: string,
  active: boolean,
): EmbedShare | null {
  const [share, setShare] = useState<EmbedShare | null>(null);
  useEffect(() => {
    if (!active || !deckId) {
      setShare(null);
      return;
    }
    let stopped = false;
    const load = () =>
      loadShares(deckId)
        .then((shares) => {
          if (!stopped)
            setShare(shares.find((s) => s.element === elementId) ?? null);
        })
        .catch(() => {});
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [deckId, elementId, active]);
  return share;
}

/** 画面に入るまでアプリを起動しないタイル。 */
export function LazyTile({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="embed-share-tile-body">
      {visible ? children : <p className="console-note">読み込んでいます…</p>}
    </div>
  );
}

type RowState = { updated: number; state: string | null };

/**
 * 共有中のアプリについて、参加者全員の画面を一覧する（見るだけ）。
 * 拡大表示も同じ控えから描くので、一覧と同じライブ更新が届く。
 */
export function EmbedShareGallery({
  deckId,
  element,
  onClose,
}: {
  deckId: string;
  element: Element;
  onClose: () => void;
}) {
  const worksheets = useWorksheets();
  const myId = worksheets.userId ?? "";
  const [metas, setMetas] = useState<EmbedStateMeta[] | null>(null);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [cache, setCache] = useState<Map<string, RowState>>(new Map());
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const fetchingRef = useRef<Set<string>>(new Set());

  // 一覧と共有の状態を定期的に読み直す。状態が削除された生徒は
  // 一覧から消え、共有が止まったらその旨を出す。
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const [states, shares] = await Promise.all([
          api<{ states: EmbedStateMeta[] }>(
            `/api/decks/${deckId}/embed-states`,
          ).then((r) => r.states),
          loadShares(deckId),
        ]);
        if (stopped) return;
        setMetas(states.filter((s) => s.element === element.id));
        setError("");
        if (!shares.some((s) => s.element === element.id)) setEnded(true);
      } catch {
        if (!stopped)
          setError("みんなの画面を読み込めませんでした。");
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [deckId, element.id]);

  // 変わった生徒の状態だけを取り直す（変化のないアプリは触らない）。
  useEffect(() => {
    if (!metas) return;
    for (const meta of metas) {
      const key = meta.respondentId;
      const held = cacheRef.current.get(key);
      if (held && held.updated === meta.updated) continue;
      const flightKey = `${key}:${meta.updated}`;
      if (fetchingRef.current.has(flightKey)) continue;
      fetchingRef.current.add(flightKey);
      api<{ state: string | null }>(
        `/api/decks/${deckId}/embed-states/${encodeURIComponent(element.id)}?respondent=${encodeURIComponent(key)}`,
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
  }, [metas, deckId, element.id]);

  const rows = metas ?? [];
  const label = (meta: EmbedStateMeta, index: number) =>
    meta.respondentId === myId
      ? "自分"
      : meta.name
        ? `${meta.name}さん`
        : `生徒${index + 1}`;
  const selectedMeta = rows.find((m) => m.respondentId === selected) ?? null;

  return createPortal(
    <div
      className="embed-share"
      role="dialog"
      aria-modal="true"
      aria-label="みんなのアプリ画面（見るだけ）"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="embed-share-dialog">
        <div className="embed-share-head">
          <strong>みんなのアプリ画面（見るだけ）</strong>
          <span>
            ここでの操作は保存されません。みんなの作業が進むと、自動で新しい画面になります
          </span>
          <button type="button" onClick={onClose}>
            閉じる
          </button>
        </div>
        {error && (
          <p className="console-note" role="alert">
            {error}
          </p>
        )}
        {ended ? (
          <p className="console-note embed-share-ended">
            先生が共有を終わりました。
          </p>
        ) : metas === null ? (
          <p className="console-note">読み込んでいます…</p>
        ) : selectedMeta ? (
          <div className="embed-share-focus">
            <div className="embed-share-tile-head">
              <strong>{label(selectedMeta, rows.indexOf(selectedMeta))}</strong>
              <button type="button" onClick={() => setSelected(null)}>
                一覧にもどる
              </button>
            </div>
            <div className="embed-share-focus-body">
              {cache.get(selectedMeta.respondentId) ? (
                <SlideEmbed
                  element={element}
                  interactive
                  review={{
                    respondentId: selectedMeta.respondentId,
                    name:
                      selectedMeta.name ??
                      label(selectedMeta, rows.indexOf(selectedMeta)),
                    state: cache.get(selectedMeta.respondentId)!.state,
                  }}
                />
              ) : (
                <p className="console-note">読み込んでいます…</p>
              )}
            </div>
          </div>
        ) : rows.length === 0 ? (
          <p className="console-note">
            まだ誰の画面も保存されていません。アプリを操作すると、ここに出ます。
          </p>
        ) : (
          <div className="embed-share-grid">
            {rows.map((meta, index) => {
              const held = cache.get(meta.respondentId);
              return (
                <div
                  key={meta.respondentId}
                  className="embed-share-tile"
                  data-embed-share-student={meta.respondentId}
                >
                  <div className="embed-share-tile-head">
                    <strong>{label(meta, index)}</strong>
                    <button
                      type="button"
                      onClick={() => setSelected(meta.respondentId)}
                    >
                      大きく見る
                    </button>
                  </div>
                  <LazyTile>
                    {held ? (
                      <SlideEmbed
                        element={element}
                        interactive
                        review={{
                          respondentId: meta.respondentId,
                          name: meta.name ?? label(meta, index),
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
        )}
      </div>
    </div>,
    document.body,
  );
}
