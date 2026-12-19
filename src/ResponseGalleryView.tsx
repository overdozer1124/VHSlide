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
import { useStudentText } from "./StudentTextContext";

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
  const t = useStudentText();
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
      {t("gallery.title")}
    </button>
  );
}

/** Pinch-in returns from a full-size view to the thumbnails. The
 * same gesture arrives in three shapes: two touch pointers closing,
 * a trackpad pinch (browsers report it as a Ctrl+wheel zoom), and
 * Safari's gesture events. Listeners are native so the wheel handler
 * can stop the browser zooming the whole page while a slide is open. */
function usePinchBack<T extends HTMLElement>(
  back: () => void,
  active: boolean,
) {
  const ref = useRef<T | null>(null);
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let start: number | undefined;
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        start = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size !== 2 || !start) return;
      const [a, b] = [...pointers.values()];
      if (Math.hypot(a.x - b.x, a.y - b.y) < start * 0.65) {
        start = undefined;
        pointers.clear();
        backRef.current();
      }
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) start = undefined;
    };
    let wheelSum = 0;
    let wheelTimer: ReturnType<typeof setTimeout> | undefined;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      // A change of direction starts a new gesture: a pinch-out just
      // before must not cancel the pinch-in that follows it.
      if (wheelSum !== 0 && Math.sign(delta) !== Math.sign(wheelSum))
        wheelSum = 0;
      wheelSum += delta;
      if (wheelTimer) clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        wheelSum = 0;
      }, 300);
      if (wheelSum > 60) {
        wheelSum = 0;
        backRef.current();
      }
    };
    const gesture = (e: Event) => {
      const scale = (e as unknown as { scale?: number }).scale;
      if (typeof scale === "number" && scale < 0.8) {
        e.preventDefault();
        backRef.current();
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturechange", gesture);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturechange", gesture);
      if (wheelTimer) clearTimeout(wheelTimer);
    };
  }, [active]);
  return ref;
}

/** A read-only workspace for the publicly shared response cards. */
export function ResponseGalleryView({ onClose }: { onClose: () => void }) {
  const { deckId, enabled } = useWorksheets();
  const t = useStudentText();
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
  // Keyboard reading: ↑/↓ steps through the rail (the thumbnails on
  // the left), ←/→ steps through the other arrangement — the same
  // student's other slides in "by slide" mode, the neighbouring
  // students in "by author" mode. Students are matched by their
  // opaque author key, which is stable across slides.
  const authorKeyOf = (card: GalleryCard) =>
    card.authorKey ?? `id:${card.id}`;
  const moveInRail = (delta: number) => {
    if (!cardRef) return;
    const index = railEntries.findIndex(
      (entry) =>
        entry.galleryIndex === cardRef.galleryIndex &&
        entry.card.id === cardRef.cardId,
    );
    if (index < 0) return;
    const next =
      railEntries[
        Math.max(0, Math.min(railEntries.length - 1, index + delta))
      ];
    if (
      next &&
      (next.galleryIndex !== cardRef.galleryIndex ||
        next.card.id !== cardRef.cardId)
    )
      setCardRef({ galleryIndex: next.galleryIndex, cardId: next.card.id });
  };
  const moveAcross = (delta: number) => {
    if (!cardRef || !activeCard) return;
    if (mode === "author") {
      const current = authorGroups.findIndex(
        (group) => group.key === activeAuthor?.key,
      );
      if (current < 0) return;
      for (
        let i = current + delta;
        i >= 0 && i < authorGroups.length;
        i += delta
      ) {
        const cards = authorGroups[i].entries.filter(
          (entry) => entry.kind === "card",
        );
        if (!cards.length) continue;
        const pick =
          cards.find(
            (entry) =>
              entry.kind === "card" &&
              entry.galleryIndex === cardRef.galleryIndex,
          ) ?? cards[0];
        if (pick.kind === "card")
          setCardRef({
            galleryIndex: pick.galleryIndex,
            cardId: pick.card.id,
          });
        return;
      }
      return;
    }
    const key = authorKeyOf(activeCard);
    for (
      let i = cardRef.galleryIndex + delta;
      i >= 0 && i < galleries.length;
      i += delta
    ) {
      const card = galleries[i].cards.find(
        (candidate) => authorKeyOf(candidate) === key,
      );
      if (card) {
        setCardRef({ galleryIndex: i, cardId: card.id });
        return;
      }
    }
  };
  // Keep the rail's current thumbnail in view after a keyboard move,
  // and keep keyboard focus inside the reader: the tile that was
  // clicked unmounts when the detail opens, which would otherwise
  // drop focus to the page body and the arrow keys with it.
  const readerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cardRef) return;
    readerRef.current?.focus({ preventScroll: true });
    document
      .querySelector('[data-rail-current="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [cardRef]);
  // Pinch-in on a full-size view returns to the thumbnails (the hook
  // below also covers trackpad pinches).
  const sharePinchRef = usePinchBack<HTMLElement>(
    () => setShareId(undefined),
    Boolean(activeShare),
  );
  const cardPinchRef = usePinchBack<HTMLDivElement>(
    () => setCardRef(undefined),
    Boolean(activeCard),
  );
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
        if (
          activeCard &&
          (e.key === "ArrowUp" ||
            e.key === "ArrowDown" ||
            e.key === "ArrowLeft" ||
            e.key === "ArrowRight") &&
          !(e.target as HTMLElement).closest(
            'input, select, textarea, [contenteditable="true"]',
          )
        ) {
          e.preventDefault();
          if (e.key === "ArrowUp") moveInRail(-1);
          else if (e.key === "ArrowDown") moveInRail(1);
          else if (e.key === "ArrowLeft") moveAcross(-1);
          else moveAcross(1);
          return;
        }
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
          {inDetail ? t("gallery.backToList") : t("gallery.backToWork")}
        </button>
        <strong>
          {t("gallery.title")}
          {inDetail ? t("gallery.viewOnly") : ""}
        </strong>
        {activeCard && (
          <span className="response-workspace-hint">
            ↑↓{" "}
            {mode === "author"
              ? t("gallery.wordSlide")
              : t("gallery.wordStudent")}{" "}
            ・ ←→{" "}
            {mode === "author"
              ? t("gallery.wordStudent")
              : t("gallery.wordSlide")}
          </span>
        )}
        {!inDetail && mode === "slide" && (
          <label>
            {t("gallery.pickSlide")}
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
                  {index + 1}. {item.slide.title || t("gallery.untitled")}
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
              {t("gallery.bySlide")}
            </button>
            <button
              className="button outline"
              aria-pressed={mode === "author"}
              onClick={() => setMode("author")}
            >
              {t("gallery.byAuthor")}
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
        <p>{t("gallery.none")}</p>
      ) : activeShare ? (
        <main
          className="response-workspace-detail"
          ref={sharePinchRef}
          style={{ touchAction: "pan-x pan-y" }}
        >
          <h2>
            {activeShare.name
              ? t("common.slideOf", { name: activeShare.name })
              : t("gallery.studentSlide")}
          </h2>
          <div className="response-workspace-detail-slide">
            <Canvas slide={activeShare.slide} zoom={0.85} />
          </div>
        </main>
      ) : activeCard && activeGallery ? (
        <div
          className="response-workspace-reader"
          ref={(node) => {
            cardPinchRef.current = node;
            readerRef.current = node;
          }}
          tabIndex={-1}
          style={{ touchAction: "pan-x pan-y" }}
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
                data-rail-current={
                  galleryIndex === cardRef?.galleryIndex &&
                  card.id === cardRef?.cardId
                    ? "true"
                    : undefined
                }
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
            <div className="response-workspace-detail-slide response-workspace-detail-slide-fill">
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
                      {galleryIndex + 1}.{" "}
                      {gallery.slide.title || t("gallery.untitled")} ·{" "}
                      {t("gallery.answerCount", { n: gallery.cards.length })}
                      {shares.length
                        ? t("gallery.shareCount", { n: shares.length })
                        : ""}
                    </h3>
                    {!gallery.cards.length && !shares.length && (
                      <p>{t("gallery.noneYet")}</p>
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
                        <h4>{t("gallery.studentMade")}</h4>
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
                  ? t("gallery.authorName", { name: group.name })
                  : authorGroups.length > 1
                    ? t("gallery.studentN", { n: groupIndex + 1 })
                    : t("gallery.wordStudent");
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
              <p>{t("gallery.noneYet")}</p>
            )}
        </main>
      )}
    </section>,
    document.body,
  );
}
