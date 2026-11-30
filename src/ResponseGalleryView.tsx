import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./cloud";
import { usePageVisible } from "./usePageVisible";
import { useWorksheets } from "./WorksheetContext";
import { ResponseGalleryCard } from "./ResponseGalleryPanel";
import { Canvas } from "./Canvas";
import { W } from "./model";
import type { GalleryCard, ResponseGallery } from "./responseGallery";
import type { EditShareView } from "./editSlides";
import { galleryAuthors, findShare } from "./galleryGrouping";

type CardRef = { galleryIndex: number; cardId: string };

/** Direct entry to the shared response workspace from the first
 * screen (the map toolbar). Renders only while the host is sharing at
 * least one slide, so students can open the shared slides in one tap
 * instead of going through the form panel. */
export function SharedGalleryLaunchButton({
  onOpen,
}: {
  onOpen: () => void;
}) {
  const { deckId, enabled } = useWorksheets();
  const pageVisible = usePageVisible();
  const [hasGallery, setHasGallery] = useState(false);
  useEffect(() => {
    if (!enabled || !pageVisible) {
      setHasGallery(false);
      return;
    }
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const data = await api<{
          gallery: ResponseGallery | null;
          galleries?: ResponseGallery[];
        }>(`/api/decks/${deckId}/gallery`);
        if (!stopped)
          setHasGallery(
            (data.galleries?.length ?? (data.gallery ? 1 : 0)) > 0,
          );
      } catch {
        if (!stopped) setHasGallery(false);
      }
      if (!stopped) timer = setTimeout(refresh, 10000);
    };
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [deckId, enabled, pageVisible]);
  if (!hasGallery) return null;
  return (
    <button className="button primary" onClick={onOpen}>
      共有された回答スライド
    </button>
  );
}

/** A read-only workspace for the publicly shared response cards. */
export function ResponseGalleryView({ onClose }: { onClose: () => void }) {
  const { deckId, enabled } = useWorksheets();
  const pageVisible = usePageVisible();
  const [galleries, setGalleries] = useState<ResponseGallery[]>([]);
  const [selected, setSelected] = useState("");
  const [cardRef, setCardRef] = useState<CardRef>();
  const [shareId, setShareId] = useState<string>();
  const [mode, setMode] = useState<"slide" | "author">("slide");
  const [zoom, setZoom] = useState(100);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) {
      setGalleries([]);
      setSelected("");
      setCardRef(undefined);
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
  const activeShare = findShare(galleries, shareId);
  const activeGallery = cardRef ? galleries[cardRef.galleryIndex] : undefined;
  const activeCard = activeGallery?.cards.find(
    (card) => card.id === cardRef?.cardId,
  );
  const authorGroups = galleryAuthors(galleries);
  const activeAuthor = cardRef
    ? authorGroups.find((group) =>
        group.entries.some(
          (entry) =>
            entry.kind === "card" &&
            entry.galleryIndex === cardRef.galleryIndex &&
            entry.card.id === cardRef.cardId,
        ),
      )
    : undefined;
  // The reader's rail: the active card's slide-mates in "by slide"
  // mode, the active student's own cards in "by author" mode.
  const railEntries: { card: GalleryCard; galleryIndex: number }[] =
    mode === "author" && activeAuthor
      ? activeAuthor.entries.flatMap((entry) =>
          entry.kind === "card"
            ? [{ card: entry.card, galleryIndex: entry.galleryIndex }]
            : [],
        )
      : activeGallery
        ? activeGallery.cards.map((card) => ({
            card,
            galleryIndex: cardRef!.galleryIndex,
          }))
        : [];
  const totalShares = galleries.reduce(
    (sum, gallery) => sum + (gallery.editSlides?.length ?? 0),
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
  const gridStyle = (count: number) => ({
    gridTemplateColumns: `repeat(${Math.max(1, Math.ceil(Math.sqrt(count)))}, ${Math.round((280 * zoom) / 100)}px)`,
  });
  const cardTile = (
    card: GalleryCard,
    gallery: ResponseGallery,
    galleryIndex: number,
    caption: string,
  ) => (
    <article
      key={`${galleryIndex}-${card.id}`}
      className="response-workspace-card"
      role="button"
      tabIndex={0}
      aria-label={`${card.name}の回答を閲覧`}
      onClick={() => setCardRef({ galleryIndex, cardId: card.id })}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setCardRef({ galleryIndex, cardId: card.id });
        }
      }}
    >
      <div aria-hidden="true">
        <ResponseGalleryCard card={card} slide={gallery.slide} />
      </div>
      <strong>{caption}</strong>
    </article>
  );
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
  const inDetail = Boolean(activeCard || activeShare);
  return createPortal(
    <section
      className="response-workspace"
      aria-label="共有された回答スライド"
      role="dialog"
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (cardRef) setCardRef(undefined);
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
            activeCard
              ? () => setCardRef(undefined)
              : activeShare
                ? () => setShareId(undefined)
                : onClose
          }
        >
          {inDetail ? "回答一覧へ" : "作品に戻る"}
        </button>
        <strong>共有された回答スライド{inDetail ? "・閲覧のみ" : ""}</strong>
        {!inDetail && mode === "slide" && (
          <label>
            スライドを選択
            <select
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                const index = galleries.findIndex(
                  (item) => item.slide.id === e.target.value,
                );
                requestAnimationFrame(() =>
                  document
                    .getElementById(`gallery-section-${index}`)
                    ?.scrollIntoView({ block: "start" }),
                );
              }}
            >
              {galleries.map((item, index) => (
                <option key={item.slide.id} value={item.slide.id}>
                  {index + 1}. {item.slide.title || "無題"}
                </option>
              ))}
            </select>
          </label>
        )}
        {!inDetail && (
          <div role="group" aria-label="表示方法">
            <button
              className="button outline"
              aria-pressed={mode === "slide"}
              onClick={() => setMode("slide")}
            >
              スライドごと
            </button>
            <button
              className="button outline"
              aria-pressed={mode === "author"}
              onClick={() => setMode("author")}
            >
              作成者ごと
            </button>
          </div>
        )}
        {!inDetail && (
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
      {!galleries.length ? (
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
      ) : activeCard && activeGallery ? (
        <div
          className="response-workspace-reader"
          {...pinchBack(() => setCardRef(undefined))}
        >
          <aside className="response-workspace-rail" aria-label="回答一覧">
            {railEntries.map(({ card, galleryIndex }) => (
              <div
                key={`${galleryIndex}-${card.id}`}
                className="response-workspace-rail-card"
                role="button"
                tabIndex={0}
                aria-label={`${card.name}の回答を閲覧`}
                aria-current={card.id === activeCard.id ? "page" : undefined}
                onClick={() => setCardRef({ galleryIndex, cardId: card.id })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setCardRef({ galleryIndex, cardId: card.id });
                  }
                }}
              >
                <div aria-hidden="true">
                  <ResponseGalleryCard
                    card={card}
                    slide={galleries[galleryIndex].slide}
                  />
                </div>
                <strong>{card.name}</strong>
              </div>
            ))}
          </aside>
          <main className="response-workspace-detail">
            <h2>{activeCard.name}</h2>
            <div className="response-workspace-detail-slide">
              <ResponseGalleryCard card={activeCard} slide={activeGallery.slide} />
            </div>
          </main>
        </div>
      ) : (
        <main className="response-workspace-map">
          {mode === "slide"
            ? galleries.map((gallery, galleryIndex) => {
                const shares = gallery.editSlides ?? [];
                return (
                  <section
                    key={gallery.slide.id}
                    id={`gallery-section-${galleryIndex}`}
                    aria-label={`${galleryIndex + 1}. ${gallery.slide.title || "無題"}`}
                  >
                    <h3>
                      {galleryIndex + 1}. {gallery.slide.title || "無題"} ·{" "}
                      {gallery.cards.length}人の回答
                      {shares.length ? ` · 生徒のスライド${shares.length}枚` : ""}
                    </h3>
                    {!gallery.cards.length && !shares.length && (
                      <p>共有された回答はまだありません。</p>
                    )}
                    {!!gallery.cards.length && (
                      <div
                        className="response-workspace-grid"
                        style={gridStyle(gallery.cards.length)}
                      >
                        {gallery.cards.map((card) =>
                          cardTile(card, gallery, galleryIndex, card.name),
                        )}
                      </div>
                    )}
                    {!!shares.length && (
                      <>
                        <h4>生徒が作ったスライド</h4>
                        <div
                          className="response-workspace-grid"
                          style={gridStyle(shares.length)}
                        >
                          {shares.map((share) =>
                            shareTile(share, share.name ?? ""),
                          )}
                        </div>
                      </>
                    )}
                  </section>
                );
              })
            : authorGroups.map((group, groupIndex) => {
                const heading = group.name
                  ? `${group.name}さん`
                  : authorGroups.length > 1
                    ? `生徒 ${groupIndex + 1}`
                    : "生徒";
                return (
                <section
                  key={group.key}
                  aria-label={
                    group.name ? `${group.name}さんの回答` : "生徒の回答"
                  }
                >
                  <h3>{heading}</h3>
                  <div
                    className="response-workspace-grid"
                    style={gridStyle(group.entries.length)}
                  >
                    {group.entries.map((entry) =>
                      entry.kind === "card"
                        ? cardTile(
                            entry.card,
                            galleries[entry.galleryIndex],
                            entry.galleryIndex,
                            `${entry.galleryIndex + 1}. ${entry.slideTitle}`,
                          )
                        : shareTile(
                            entry.share,
                            `${entry.galleryIndex + 1}. ${entry.slideTitle}`,
                          ),
                    )}
                  </div>
                </section>
                );
              })}
          {!totalShares &&
            !galleries.some((gallery) => gallery.cards.length) && (
              <p>共有された回答はまだありません。</p>
            )}
        </main>
      )}
    </section>,
    document.body,
  );
}
