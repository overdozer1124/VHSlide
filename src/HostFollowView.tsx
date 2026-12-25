import { ResponseFieldLauncher } from "./ResponseFieldLauncher";
import { sheetList } from "./workbook";
import { useActivityPanel } from "./ActivitiesPanel";
import { defaultAxisLabel } from "./axes";
import { useStudentText } from "./StudentTextContext";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Deck, Slide } from "./model";
import { studentDeck } from "./hiddenSlides";
import type { PublicFollowState } from "./hostFollow";
import { Canvas } from "./Canvas";
import { useWebbing } from "./WebbingContext";
import { useGroups } from "./GroupsContext";
import { WebbingMini } from "./WebbingMini";
import type { FollowTarget } from "./hostFollow";
import { useFitCanvas } from "./useFitCanvas";
import { ExpandedChart } from "./ThinkingResults";
import type { ThinkingShareView, ThinkingView } from "./thinkingTools";
export type FollowGuestActions = {
  request: () => Promise<void>;
  cancelRequest: () => Promise<void>;
  release: () => Promise<void>;
  move: (target: FollowTarget) => Promise<void>;
};
export function HostFollowView({
  book,
  deckId,
  state,
  meId,
  actions,
}: {
  book: Deck;
  deckId: string;
  state: Extract<PublicFollowState, { active: true }>;
  meId: string;
  actions: FollowGuestActions;
}) {
  const activity = useActivityPanel();
  const t = useStudentText();
  // Guests never receive hidden pages: resolve the target against the
  // student view of the deck, and when the host opens a hidden page,
  // stay on the last visible page instead of following.
  const viewBook = useMemo(() => studentDeck(book), [book]);
  const pages = viewBook.slides.filter(
      (p) => (p.sheetId ?? "main") === state.target.sheetId,
    ),
    page = pages.find((p) => p.id === state.target.pageId);
  const [lastPage, setLastPage] = useState<Slide | undefined>();
  useEffect(() => {
    if (page) setLastPage(page);
  }, [page]);
  const shownPage =
    page ??
    (lastPage && (lastPage.sheetId ?? "main") === state.target.sheetId
      ? lastPage
      : undefined);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 100);
    return () => clearTimeout(timer);
  }, []);
  const presenting = state.presenting === true;
  // Presenter delegation: the host can hand page movement to one
  // guest. Everyone sees who is presenting; the presenter gets the
  // navigation, everyone else can ask for the role.
  const presenter = state.presenter;
  const amPresenter = !!presenter && presenter.id === meId;
  const myRequest = (state.presentRequests ?? []).some((r) => r.id === meId);
  const [actionError, setActionError] = useState("");
  const [notesOpen, setNotesOpen] = useState(false);
  const run = (p: Promise<void>) => {
    setActionError("");
    void p.catch((error) =>
      setActionError(
        error instanceof Error ? error.message : t("follow.actionFailed"),
      ),
    );
  };
  const orderedPages = [...pages].sort((a, b) => a.y - b.y || a.x - b.x);
  const currentIndex = orderedPages.findIndex(
    (p) => p.id === state.target.pageId,
  );
  const moveTo = (page: Slide | undefined) => {
    if (!page) return;
    run(
      actions.move({
        mode: "page",
        sheetId: page.sheetId ?? "main",
        pageId: page.id,
      }),
    );
  };
  // The presenter can also move pages with the arrow keys. Keys are
  // ignored while typing in a field or while a select is focused, so
  // the page picker keeps its native keyboard behaviour. The listener
  // runs in the capture phase. The follow lock (useFollowLock) lets
  // the presenter's arrow keys through for this handler; capturing
  // here keeps the editor behind the overlay from also claiming them.
  useEffect(() => {
    if (
      !amPresenter ||
      state.pinned ||
      (state.target.mode !== "page" && state.target.mode !== "map")
    )
      return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      )
        return;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        moveTo(orderedPages[currentIndex + 1]);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        moveTo(orderedPages[currentIndex - 1]);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [amPresenter, state.pinned, state.target.mode, currentIndex, orderedPages]);
  return (
    <section
      className={`host-follow-overlay ${presenting ? "is-presenting" : ""}`}
      inert={activity.open}
      aria-hidden={activity.open || undefined}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="ホストの画面"
      data-mode={state.target.mode}
    >
      {!presenting && (
        <>
          <header>
            <strong>
              {state.pinned
                ? t("follow.pinned")
                : amPresenter
                  ? t("follow.youPresenting")
                  : presenter
                    ? t("follow.presenterNow", { name: presenter.name })
                    : t("follow.hostScreen", { name: state.host.name })}
            </strong>
            <span>
              {amPresenter
                ? t("follow.presenterHint")
                : t("follow.lockedHint")}
            </span>
            <ResponseFieldLauncher />
          </header>
          <p className="host-follow-notice" role="status">
            {state.pinned
              ? t("follow.pinnedNotice")
              : amPresenter
                ? t("follow.youPresentingNotice")
                : presenter
                  ? t("follow.presenterNotice", { name: presenter.name })
                  : t("follow.gatherNotice")}
          </p>
          <div className="host-follow-presenter-bar">
            {amPresenter ? (
              <>
                {(state.target.mode === "page" ||
                  state.target.mode === "map") &&
                  !state.pinned && (
                  <span className="host-follow-presenter-nav">
                    <button
                      type="button"
                      disabled={currentIndex <= 0}
                      onClick={() => moveTo(orderedPages[currentIndex - 1])}
                    >
                      {t("follow.prevPage")}
                    </button>
                    <button
                      type="button"
                      disabled={
                        currentIndex < 0 ||
                        currentIndex >= orderedPages.length - 1
                      }
                      onClick={() => moveTo(orderedPages[currentIndex + 1])}
                    >
                      {t("follow.nextPage")}
                    </button>
                    <select
                      aria-label="移動先のページ"
                      value={state.target.pageId ?? ""}
                      onChange={(event) => {
                        const slide = viewBook.slides.find(
                          (s) => s.id === event.target.value,
                        );
                        moveTo(slide);
                      }}
                    >
                      {sheetList(viewBook).map((sheet) => (
                        <optgroup key={sheet.id} label={sheet.name}>
                          {viewBook.slides
                            .filter(
                              (s) => (s.sheetId ?? "main") === sheet.id,
                            )
                            .sort((a, b) => a.y - b.y || a.x - b.x)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.y + 1}.{s.x + 1}　{s.title}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </span>
                )}
                <span className="host-follow-presenter-hint">
                  {state.target.mode === "map"
                    ? t("follow.mapHint")
                    : t("follow.keyHint")}
                </span>
                <button
                  type="button"
                  aria-pressed={notesOpen}
                  onClick={() => setNotesOpen((v) => !v)}
                >
                  {notesOpen ? t("follow.notesClose") : t("follow.notesOpen")}
                </button>
                <button type="button" onClick={() => run(actions.release())}>
                  {t("follow.endPresent")}
                </button>
              </>
            ) : !presenter && !state.pinned ? (
              myRequest ? (
                <>
                  <span role="status">{t("follow.requesting")}</span>
                  <button
                    type="button"
                    onClick={() => run(actions.cancelRequest())}
                  >
                    {t("follow.cancelRequest")}
                  </button>
                </>
              ) : (
                <>
                  <span>{t("follow.canPresent")}</span>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => run(actions.request())}
                  >
                    {t("follow.request")}
                  </button>
                </>
              )
            ) : null}
            {actionError && (
              <span role="alert" className="host-follow-presenter-error">
                {actionError}
              </span>
            )}
          </div>
          {amPresenter && notesOpen && (
            <div className="host-follow-presenter-notes">
              <strong>
                {t("follow.speakerNotes")}
                {orderedPages[currentIndex]
                  ? `（${orderedPages[currentIndex].y + 1}.${orderedPages[currentIndex].x + 1}　${orderedPages[currentIndex].title}）`
                  : ""}
              </strong>
              {orderedPages[currentIndex]?.speakerNotes ? (
                <p>{orderedPages[currentIndex].speakerNotes}</p>
              ) : (
                <p className="host-follow-presenter-notes-empty">
                  {t("follow.noNotes")}
                </p>
              )}
            </div>
          )}
        </>
      )}
      {!ready ? (
        <div className="host-follow-wait" role="status">
          {t("follow.switching")}
        </div>
      ) : state.target.mode === "map" ? (
        <FollowMap
          book={viewBook}
          state={state}
          onPickPage={
            amPresenter && !state.pinned ? (page) => moveTo(page) : undefined
          }
        />
      ) : state.target.mode === "group" ? (
        <FollowGroupMap target={state.target} presenting={presenting} />
      ) : state.target.mode === "thinking" ? (
        <FollowThinkingChart deckId={deckId} shareId={state.target.shareId} />
      ) : state.target.mode === "editslide" ? (
        <FollowEditSlide deckId={deckId} shareId={state.target.shareId} />
      ) : (
        <FollowPage page={shownPage} presenting={presenting} />
      )}
    </section>
  );
}
// Mount the measuring ref with the actual page, after the initial notice and map views.
function FollowPage({
  page,
  presenting,
}: {
  page?: Slide;
  presenting?: boolean;
}) {
  const t = useStudentText();
  return page ? (
    <FittedFollowPage
      page={page}
      caption={
        presenting ? undefined : `${page.y + 1}.${page.x + 1}　${page.title}`
      }
    />
  ) : (
    <div className="host-follow-page">
      <p role="status">{t("follow.loadingHostPage")}</p>
    </div>
  );
}
function FittedFollowPage({
  page,
  caption,
}: {
  page: Slide;
  /** The line above the page; omitted while presenting. */
  caption?: string;
}) {
  const frame = useRef<HTMLDivElement>(null),
    zoom = useFitCanvas(frame, 0, 0);
  return (
    <div className="host-follow-page" data-follow-page={page.id}>
      {caption && <p>{caption}</p>}
      <div ref={frame} className="host-follow-canvas">
        <Canvas surveyInteractive slide={page} zoom={zoom} />
      </div>
    </div>
  );
}
/** The host is showing one group's webbing map to the whole class:
 * the map large, as a viewing screen (writing stays on the slide). */
function FollowGroupMap({
  target,
  presenting,
}: {
  target: FollowTarget;
  presenting?: boolean;
}) {
  const webbing = useWebbing();
  const groups = useGroups();
  const t = useStudentText();
  const map = webbing.maps.find((m) => m.id === target.mapId);
  if (!map)
    return (
      <div className="host-follow-wait" role="status">
        {t("follow.loadingMap")}
      </div>
    );
  const group = target.groupId
    ? groups.groups.find((g) => g.id === target.groupId)
    : undefined;
  const nodes = target.groupId
    ? map.nodes.filter((n) => n.groupId === target.groupId)
    : map.nodes;
  return (
    <div className="host-follow-group">
      {!presenting && (
        <p>
          {map.title}
          {group ? ` — ${group.name}` : ""}
        </p>
      )}
      <div className="host-follow-group-stage">
        <WebbingMini nodes={nodes} large />
      </div>
    </div>
  );
}
/** The host is showing one student's (or group's) thinking chart
 * to the whole class: fetched from the share endpoint, which serves
 * a sanitized payload (no ids, no authors) only while the share is
 * live. Viewing only — nothing here writes. */
function FollowThinkingChart({
  deckId,
  shareId,
}: {
  deckId: string;
  shareId?: string;
}) {
  const t = useStudentText();
  const [view, setView] = useState<ThinkingShareView | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/decks/${deckId}/thinking-share?share=${encodeURIComponent(shareId ?? "")}&caps=steps,flow,board5`,
        );
        if (!live) return;
        if (res.ok) {
          const data = (await res.json()) as { share: ThinkingShareView };
          setView(data.share);
          setGone(false);
        } else setGone(true);
      } catch {
        // Keep the last chart on a transient failure.
      }
    };
    void load();
    const timer = setInterval(load, 10_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [deckId, shareId]);
  if (!view)
    return (
      <div className="host-follow-wait" role="status">
        {gone
          ? t("follow.noChart")
          : t("follow.loadingChart")}
      </div>
    );
  const tool: ThinkingView = {
    id: "",
    kind: view.nodes ? "flow" : "board",
    unit: view.unit,
    template: view.template,
    definition: view.definition,
    status: "open",
    scene: "",
    created: 0,
    points: [],
    locks: [],
    cards: view.cards.map((c, i) => ({
      id: `share-${i}`,
      owner: "",
      zone: c.zone,
      text: c.text,
      color: c.color,
      x: 0.5,
      y: 0.5,
      sort: c.sort,
      authorId: "",
      authorName: "",
      mine: false,
      created: c.created,
      updated: c.created,
    })),
    nodes: (view.nodes ?? []).map((n) => ({
      id: `share-${n.n}`,
      owner: "",
      parent: n.parent === null ? null : `share-${n.parent}`,
      text: n.text,
      x: n.x,
      y: n.y,
      authorId: "",
      authorName: "",
      mine: false,
      created: 0,
      updated: 0,
    })),
  };
  // D3=A: say whose chart everyone is looking at, prominently.
  // The owner's own marker appears only when the share shows
  // names (group names always show, as with the labels).
  const banner =
    view.unit === "class"
      ? t("follow.chartClass")
      : view.unit === "group"
        ? t("follow.chartOf", { label: view.label })
        : view.showNames
          ? t("follow.chartOfPerson", { label: view.label })
          : t("follow.chartOf", { label: view.label });
  const showMine =
    view.mine && (view.unit === "group" || view.showNames);
  return (
    <div className="host-follow-thinking">
      <p className="host-follow-share-banner" role="status">
        {banner}
        {showMine && (
          <span className="host-follow-mine">{t("follow.chartMine")}</span>
        )}
      </p>
      <ExpandedChart
        tool={tool}
        cards={tool.cards}
        nodes={tool.nodes}
        label={view.label}
        colorLabel={(color) =>
          view.definition.cardColors.find((c) => c.color === color)?.label ??
          ""
        }
      />
    </div>
  );
}
function FollowMap({
  book,
  state,
  onPickPage,
}: {
  book: Deck;
  state: Extract<PublicFollowState, { active: true }>;
  onPickPage?: (page: Slide) => void;
}) {
  const t = useStudentText();
  const viewport = useRef<HTMLDivElement>(null),
    [view, setView] = useState({ left: 0, top: 0, width: 1400, height: 800 });
  const pages = book.slides.filter(
      (s) => (s.sheetId ?? "main") === state.target.sheetId,
    ),
    cols = Math.max(1, ...pages.map((s) => s.x + 1)),
    rows = Math.max(1, ...pages.map((s) => s.y + 1));
  const sheet = book.sheets?.find((s) => s.id === state.target.sheetId);
  useEffect(() => {
    const n = viewport.current;
    if (!n) return;
    const update = () =>
      setView({
        left: n.scrollLeft,
        top: n.scrollTop,
        width: n.clientWidth,
        height: n.clientHeight,
      });
    const observer = new ResizeObserver(update);
    observer.observe(n);
    update();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const n = viewport.current,
      p = pages.find((s) => s.id === state.target.pageId);
    if (n && !p) n.scrollTo({ left: 0, top: 0 });
    if (n && p)
      n.scrollTo({
        left: Math.max(0, 54 + p.x * 240 - n.clientWidth / 2 + 110),
        top: Math.max(0, 48 + p.y * 170 - n.clientHeight / 2 + 75),
      });
  }, [state.target.pageId, state.target.sheetId]);
  const x0 = Math.max(0, Math.floor((view.left - 54) / 240) - 1),
    x1 = Math.min(cols - 1, Math.ceil((view.left + view.width) / 240)),
    y0 = Math.max(0, Math.floor((view.top - 48) / 170) - 1),
    y1 = Math.min(rows - 1, Math.ceil((view.top + view.height) / 170));
  return (
    <div
      className="host-follow-map"
      ref={viewport}
      aria-label="ホストの全体マップ"
      onScroll={(e) => {
        const n = e.currentTarget;
        setView({
          left: n.scrollLeft,
          top: n.scrollTop,
          width: n.clientWidth,
          height: n.clientHeight,
        });
      }}
    >
      <div
        style={{
          position: "relative",
          width: cols * 240 + 54,
          height: rows * 170 + 48,
        }}
      >
        {Array.from({ length: x1 - x0 + 1 }, (_, i) => i + x0).map((x) => (
          <div
            className="follow-column-heading"
            key={x}
            style={{ left: 54 + x * 240 }}
          >
            {x + 1}　{sheet?.columnLabels?.[x] || defaultAxisLabel("columns", x)}
          </div>
        ))}
        {Array.from({ length: y1 - y0 + 1 }, (_, i) => i + y0).map((y) => (
          <div
            className="follow-row-heading"
            key={y}
            style={{ top: 48 + y * 170 }}
          >
            {y + 1}
            <br />
            {sheet?.rowLabels?.[y] || t("follow.topic", { n: y + 1 })}
          </div>
        ))}
        {pages
          .filter((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)
          .map((p) => (
            <figure
              key={p.id}
              className={`follow-map-card${onPickPage ? " is-pickable" : ""}`}
              data-follow-page={p.id}
              data-host-focus={p.id === state.target.pageId}
              style={{ left: 54 + p.x * 240, top: 48 + p.y * 170 }}
              {...(onPickPage
                ? {
                    role: "button",
                    tabIndex: 0,
                    "aria-label": `${p.title}を全員に表示`,
                    title: t("follow.showPage"),
                    onClick: () => onPickPage(p),
                    onKeyDown: (event: React.KeyboardEvent) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onPickPage(p);
                      }
                    },
                  }
                : {})}
            >
              <Canvas slide={p} zoom={220 / 960} />
              <figcaption>
                {p.y + 1}.{p.x + 1}　{p.title}
              </figcaption>
            </figure>
          ))}
      </div>
    </div>
  );
}

/** The host is showing one student's free-edit slide to the whole
 * class (stage 2b): the snapshot the host took, fetched from the
 * share endpoint, which serves it only while this share is the
 * live follow. Viewing only — nothing here writes. */
function FollowEditSlide({
  deckId,
  shareId,
}: {
  deckId: string;
  shareId?: string;
}) {
  const t = useStudentText();
  const [view, setView] = useState<{ name?: string; slide: Slide } | null>(
    null,
  );
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/decks/${deckId}/edit-slide-share?share=${encodeURIComponent(shareId ?? "")}`,
        );
        if (!live) return;
        if (res.ok) {
          const data = (await res.json()) as {
            share: { name?: string; slide: Slide };
          };
          setView(data.share);
          setGone(false);
        } else setGone(true);
      } catch {
        // Keep the last slide on a transient failure.
      }
    };
    void load();
    const timer = setInterval(load, 10_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [deckId, shareId]);
  if (!view)
    return (
      <div className="host-follow-wait" role="status">
        {gone
          ? t("follow.noSlide")
          : t("follow.loadingSlide")}
      </div>
    );
  // Do not wrap this in another .host-follow-page: the inner one would
  // shrink to its content and freeze the canvas at the stand-in zoom.
  return (
    <FittedFollowPage
      page={view.slide}
      caption={
        view.name ? t("common.slideOf", { name: view.name }) : undefined
      }
    />
  );
}
