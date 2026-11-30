import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./cloud";
import { usePageVisible } from "./usePageVisible";
import { useWorksheets } from "./WorksheetContext";
import { ResponseGalleryCard } from "./ResponseGalleryPanel";
import { Canvas } from "./Canvas";
import { W } from "./model";
import type { ResponseGallery } from "./responseGallery";
import type { EditShareView } from "./editSlides";
import { sharesBySlide, sharesByAuthor, findShare } from "./galleryGrouping";

/** A read-only workspace for the publicly shared response cards. */
export function ResponseGalleryView({ onClose }: { onClose: () => void }) {
  const { deckId, enabled } = useWorksheets();
  const pageVisible = usePageVisible();
  const [galleries, setGalleries] = useState<ResponseGallery[]>([]);
  const [selected, setSelected] = useState("");
  const [cardId, setCardId] = useState<string>();
  const [shareId, setShareId] = useState<string>();
  const [shareMode, setShareMode] = useState<"slide" | "author">("slide");
  const [zoom, setZoom] = useState(100);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) {
      setGalleries([]);
      setSelected("");
      setCardId(undefined);
      return;
    }
    if (!pageVisible) return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const data = await api<{
          gallery: ResponseGallery | null;
          galleries?: ResponseGallery[];
        }>(`/api/decks/${deckId}/gallery`);
        if (!stopped) {
          const next = data.galleries ?? (data.gallery ? [data.gallery] : []);
          setGalleries(next);
          setSelected((id) =>
            next.some((item) => item.slide.id === id)
              ? id
              : (next[0]?.slide.id ?? ""),
          );
          setError("");
        }
      } catch (e) {
        if (!stopped) {
          setGalleries([]);
          setError((e as Error).message);
        }
      }
      if (!stopped) timer = setTimeout(refresh, 3000);
    };
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [deckId, enabled, pageVisible]);
  const gallery = galleries.find((g) => g.slide.id === selected);
  const cards = gallery?.cards ?? [];
  const active = cards.find((card) => card.id === cardId);
  const activeShare = findShare(galleries, shareId);
  const slideGroups = sharesBySlide(galleries);
  const authorGroups = sharesByAuthor(galleries);
  const totalShares = slideGroups.reduce(
    (sum, group) => sum + group.shares.length,
    0,
  );
  // Pinch-in (two fingers closing) on a full-size view returns to the
  // thumbnails, like pinching out of a photo on a tablet.
  const pinchPointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<number | undefined>(undefined);
  const pinchBack = (back: () => void) => ({
    style: { touchAction: "pan-x pan-y" } as const,
    onPointerDown: (e: React.PointerEvent) => {
      pinchPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchPointers.current.size === 2) {
        const [a, b] = [...pinchPointers.current.values()];
        pinchStart.current = Math.hypot(a.x - b.x, a.y - b.y);
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!pinchPointers.current.has(e.pointerId)) return;
      pinchPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchPointers.current.size !== 2 || !pinchStart.current) return;
      const [a, b] = [...pinchPointers.current.values()];
      if (Math.hypot(a.x - b.x, a.y - b.y) < pinchStart.current * 0.65) {
        pinchStart.current = undefined;
        pinchPointers.current.clear();
        back();
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      pinchPointers.current.delete(e.pointerId);
      if (pinchPointers.current.size < 2) pinchStart.current = undefined;
    },
    onPointerCancel: (e: React.PointerEvent) => {
      pinchPointers.current.delete(e.pointerId);
      if (pinchPointers.current.size < 2) pinchStart.current = undefined;
    },
  });
  const shareGridStyle = (count: number) => ({
    gridTemplateColumns: `repeat(${Math.max(1, Math.ceil(Math.sqrt(count)))}, ${Math.round((280 * zoom) / 100)}px)`,
  });
  const shareTile = (share: EditShareView, caption: string) => (
    <article
      key={share.id}
      className="response-workspace-card"
      role="button"
      tabIndex={0}
      aria-label="生徒のスライドを閲覧"
      onClick={() => setShareId(share.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setShareId(share.id);
        }
      }}
    >
      <div aria-hidden="true">
        <Canvas slide={share.slide} zoom={280 / W} />
      </div>
      <strong>{caption}</strong>
    </article>
  );
  const count = Math.max(1, Math.ceil(cards.length / 24));
  const current = Math.min(page, count - 1);
  const visible = cards.slice(current * 24, (current + 1) * 24);
  const columns = Math.max(1, Math.ceil(Math.sqrt(visible.length)));
  return createPortal(
    <section
      className="response-workspace"
      aria-label="共有された回答スライド"
      role="dialog"
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (cardId) setCardId(undefined);
          else if (shareId) setShareId(undefined);
          else onClose();
        }
        if (e.key === "Tab") {
          const items = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled),select:not(:disabled),[tabindex="0"]',
            ),
          );
          if (!items.length) return;
          const first = items[0],
            last = items[items.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }}
    >
      <header className="response-workspace-toolbar">
        <button
          className="button outline"
          autoFocus
          onClick={
            active
              ? () => setCardId(undefined)
              : activeShare
                ? () => setShareId(undefined)
                : onClose
          }
        >
          {active || activeShare ? "回答一覧へ" : "作品に戻る"}
        </button>
        <strong>
          共有された回答スライド{active || activeShare ? "・閲覧のみ" : ""}
        </strong>
        <label>
          スライドを選択
          <select
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setCardId(undefined);
              setShareId(undefined);
              setPage(0);
            }}
          >
            {galleries.map((item, index) => (
              <option key={item.slide.id} value={item.slide.id}>
                {index + 1}. {item.slide.title || "無題"}
              </option>
            ))}
          </select>
        </label>
        {!active && (
          <div className="response-workspace-zoom" aria-label="表示倍率">
            <button
              aria-label="縮小"
              onClick={() => setZoom((value) => Math.max(50, value - 25))}
              disabled={zoom <= 50}
            >
              −
            </button>
            <span>{zoom}%</span>
            <button
              aria-label="拡大"
              onClick={() => setZoom((value) => Math.min(200, value + 25))}
              disabled={zoom >= 200}
            >
              ＋
            </button>
          </div>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {!gallery ? (
        <p>共有されている回答スライドはありません。</p>
      ) : activeShare ? (
        <main
          className="response-workspace-detail"
          {...pinchBack(() => setShareId(undefined))}
        >
          <h2>
            {activeShare.name
              ? `${activeShare.name}さんのスライド`
              : "生徒のスライド"}
          </h2>
          <div className="response-workspace-detail-slide">
            <Canvas slide={activeShare.slide} zoom={0.85} />
          </div>
        </main>
      ) : active ? (
        <div
          className="response-workspace-reader"
          {...pinchBack(() => setCardId(undefined))}
        >
          <aside className="response-workspace-rail" aria-label="回答一覧">
            {visible.map((card) => (
              <div
                key={card.id}
                className="response-workspace-rail-card"
                role="button"
                tabIndex={0}
                aria-label={`${card.name}の回答を閲覧`}
                aria-current={card.id === active.id ? "page" : undefined}
                onClick={() => setCardId(card.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setCardId(card.id);
                  }
                }}
              >
                <div aria-hidden="true">
                  <ResponseGalleryCard card={card} slide={gallery.slide} />
                </div>
                <strong>{card.name}</strong>
              </div>
            ))}
          </aside>
          <main className="response-workspace-detail">
            <h2>{active.name}</h2>
            <div className="response-workspace-detail-slide">
              <ResponseGalleryCard card={active} slide={gallery.slide} />
            </div>
          </main>
        </div>
      ) : (
        <main className="response-workspace-map">
          <p>
            {gallery.slide.title || "無題"} · {cards.length}人の回答
            {totalShares ? ` · 生徒のスライド${totalShares}枚` : ""}
          </p>
          <div
            className="response-workspace-grid"
            style={{
              gridTemplateColumns: `repeat(${columns}, ${Math.round((280 * zoom) / 100)}px)`,
            }}
          >
            {visible.map((card) => (
              <article
                key={card.id}
                className="response-workspace-card"
                role="button"
                tabIndex={0}
                aria-label={`${card.name}の回答を閲覧`}
                onClick={() => setCardId(card.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setCardId(card.id);
                  }
                }}
              >
                <div aria-hidden="true">
                  <ResponseGalleryCard card={card} slide={gallery.slide} />
                </div>
                <strong>{card.name}</strong>
              </article>
            ))}
          </div>
          {!cards.length && !totalShares && (
            <p>共有された回答はまだありません。</p>
          )}
          {!!totalShares && (
            <section aria-label="生徒が作ったスライド">
              <div className="response-workspace-share-head">
                <h3>生徒が作ったスライド</h3>
                <div role="group" aria-label="生徒のスライドの表示方法">
                  <button
                    className="button outline"
                    aria-pressed={shareMode === "slide"}
                    onClick={() => setShareMode("slide")}
                  >
                    スライドごと
                  </button>
                  <button
                    className="button outline"
                    aria-pressed={shareMode === "author"}
                    onClick={() => setShareMode("author")}
                  >
                    作成者ごと
                  </button>
                </div>
              </div>
              {shareMode === "slide"
                ? slideGroups.map((group) => (
                    <section
                      key={group.slideIndex}
                      aria-label={`${group.slideIndex + 1}. ${group.slideTitle}の生徒のスライド`}
                    >
                      <h4>
                        {group.slideIndex + 1}. {group.slideTitle}
                      </h4>
                      <div
                        className="response-workspace-grid"
                        style={shareGridStyle(group.shares.length)}
                      >
                        {group.shares.map((share) =>
                          shareTile(share, share.name ?? ""),
                        )}
                      </div>
                    </section>
                  ))
                : authorGroups.map((group) => (
                    <section
                      key={group.authorKey}
                      aria-label={
                        group.name
                          ? `${group.name}さんのスライド`
                          : "生徒のスライド"
                      }
                    >
                      <h4>{group.name ? `${group.name}さん` : "生徒"}</h4>
                      <div
                        className="response-workspace-grid"
                        style={shareGridStyle(group.entries.length)}
                      >
                        {group.entries.map((entry) =>
                          shareTile(
                            entry.share,
                            `${entry.slideIndex + 1}. ${entry.slideTitle}`,
                          ),
                        )}
                      </div>
                    </section>
                  ))}
            </section>
          )}
          {count > 1 && (
            <nav aria-label="回答のページ">
              <button disabled={!current} onClick={() => setPage(current - 1)}>
                前へ
              </button>
              <span>
                {current + 1} / {count}
              </span>
              <button
                disabled={current >= count - 1}
                onClick={() => setPage(current + 1)}
              >
                次へ
              </button>
            </nav>
          )}
        </main>
      )}
    </section>,
    document.body,
  );
}
