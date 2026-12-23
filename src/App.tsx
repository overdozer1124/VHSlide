import { DragGhost } from "./Canvas";
import { syncFormDefinitions } from "./syncFormDefinitions";
import { separateWorksheet } from "./worksheetLayout";
import type {
  WorksheetDefinition,
  WorksheetField,
  WorksheetView,
} from "./worksheets";
import type { FormDraft } from "./formEditing";
import { ToolbarScroller } from "./ToolbarScroller";
import { ResponseGalleryPanel } from "./ResponseGalleryPanel";
import {
  ResponseGalleryView,
  SharedGalleryLaunchButton,
} from "./ResponseGalleryView";
import { AnswerProvider } from "./AnswerStore";
import {
  rebindMergedWorksheet,
  type WorksheetMergeInfo,
} from "./worksheetMerge";
import { linkSurveyResult, snapshotSurveyResults } from "./surveyResults";
import { chartColors } from "./chartData";
import { ActivitiesPanel, ActivityPanelProvider } from "./ActivitiesPanel";
import {
  ResponseFieldCreator,
  ResponseFieldLauncher,
} from "./ResponseFieldLauncher";
import { PrevAnswerCreator } from "./PrevAnswerTools";
import { WorksheetPanel } from "./WorksheetPanel";
import { QuestionCreate } from "./QuestionCreate";
import { QuestionResults } from "./QuestionResults";
import { WorksheetProvider } from "./WorksheetContext";
import type { WorksheetHandle } from "./WorksheetContext";
import { EditSlideProvider } from "./EditSlideContext";
import { EditSlidePanel } from "./EditSlidePanel";
import { SlideEditSlide } from "./SlideEditSlide";
import { WebbingProvider } from "./WebbingContext";
import { ThinkingProvider } from "./ThinkingContext";
import { GroupsProvider } from "./GroupsContext";
import { DeckPollProvider } from "./deckPoll";
import { parseWebbingBinding } from "./webbingBinding";
import { ThinkingPanel } from "./ThinkingPanel";
import { parseThinkingBinding } from "./thinkingBinding";
import type { ThinkingView } from "./thinkingTools";
import { EmbedPanel } from "./EmbedPanel";
import { embedHostName, parseEmbedBinding } from "./embedBinding";
import type { WebbingView } from "./webbing";
import { parseWorksheetBinding, WORKSHEET_FIELD_MAX } from "./worksheets";
import { createElement } from "react";
import { SurveySlideContext } from "./SurveySlideContext";
import type { SurveySlideData } from "./SurveySlideContext";
import { parseSurveyBinding } from "./surveyBinding";
import { SurveyPanel } from "./SurveyPanel";
import { insertSurveyResults } from "./surveySlides";
import { importPptx, dataUrlToFile } from "./pptx";
import { importPdf } from "./pdfImport";
import { LessonImportDialog } from "./LessonImportDialog";
import type { LessonImportState } from "./LessonImportDialog";
import {
  LESSONSPEC_FORMAT,
  LessonSpecError,
  importSpecText,
  importSpecValue,
  readLessonPackage,
  validateSpec,
} from "./lessonEngine";
import { axisIndex } from "./axes";
import { ImportRowChoiceDialog } from "./ImportRowChoiceDialog";
import { prepareImportedForms } from "./importForms";
import { useFollowLock } from "./useFollowLock";
import type {
  FollowTarget,
  ChartShowRequest,
  EditSlideShowRequest,
} from "./hostFollow";
import { requestBackgroundSave } from "./backgroundSave";
import { HostFollowView } from "./HostFollowView";
import { TeacherConsole } from "./TeacherConsole";
import { LearningRecord } from "./LearningRecord";
import { addGuestPage } from "./guestPages";
import { FitReview } from "./FitReview";
import { fitKey, needsFitCheck } from "./checkContentFit";
import type { FitIssue } from "./contentFit";
import { SaveState } from "./SaveState";
import { BackupDialog } from "./BackupDialog";
import { DeckSizeDialog } from "./DeckSizeDialog";
import {
  batchAxes,
  removeEmptyCellShiftLeft,
  removePageShiftLeft,
  removeSelectedPages,
} from "./mapBatch";
import { PageScopeSummary } from "./PageScopeSummary";
import {
  bindMapFilter,
  presentationStartId,
  resolveMapFilter,
  resolvePageScope,
  type PageScope,
} from "./pageScope";
import {
  presentationState,
  presentationNeighbor,
  type PresentationSession,
} from "./presentationSession";
import { assignmentReadiness } from "./assignmentReadiness";
import { CacheRecoveryNotice } from "./CacheRecoveryNotice";
import { alignRichParagraphs } from "./richText";
import { formatSelectedShapes, formatSelectedText } from "./multiFormatting";
import {
  expandGroups,
  groupElements,
  ungroupElements,
  resolveConnections,
  removeObjects,
  copyElements,
} from "./structureData";
import {
  arrangeStructured,
  matchStructuredSizes,
  type MatchSize,
} from "./structuredEditing";
import { coverCrop } from "./imageData";
import { duplicateObjects, translateElements } from "./objectEditing";
import type { Arrange } from "./objectEditing";
import { createTable } from "./tableData";
import { SlideActionDialog } from "./SlideActionDialog";
import type { SlideAction } from "./SlideActionDialog";
import { ActionMenu } from "./ActionMenu";
import { assignedSlides, routeSlides } from "./learningTools";
import { hostAccess, canEdit } from "./permissions";
import {
  isSlideHidden,
  nearestVisibleSlide,
  studentDeck,
} from "./hiddenSlides";
import { saveLocalVersion } from "./localHistory";
import { saveLocalDeckCopy } from "./localDeckCache";
import { CloudRecoveryNotice } from "./CloudRecoveryNotice";
import { useEffect, useRef, useState, useMemo, lazy, Suspense } from "react";
import { flushSync } from "react-dom";
import { WorkspaceTransition } from "./WorkspaceTransition";
import type { WorkspaceFlight } from "./WorkspaceTransition";
import {
  Cloud,
  LayoutGrid,
  FolderOpen,
  Presentation,
  Redo2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import type { Deck, Element, Shape, Slide, GridMove } from "./model";
import {
  blank,
  bounds,
  H,
  MAX_FILE_BYTES,
  MAX_SLIDES,
  insert,
  insertGridLine,
  duplicateSlide,
  duplicateRowGroup,
  editorNeighbor,
  rememberRowPage,
  swapRowGroups,
  insertMovedRowGroup,
  movePage,
  insertMovedPage,
  defaultBackgroundImage,
  parseDeck,
  removeRowGroup,
  rowPage,
  sample,
  serializeDeck,
  swap,
  uid,
  W,
} from "./model";
import { MapView } from "./MapView";
import { closestZoom, useWorkspacePreferences } from "./workspacePreferences";
import { Editor } from "./Editor";
import { prepareSpeakerWindow, type SpeakerLaunch } from "./useSpeakerWindow";
import { PresentationView } from "./PresentationView";
import { ThumbnailMenu } from "./ThumbnailMenu";
import type {
  ThumbnailAction,
  ThumbnailMenuState,
  OpenThumbnailMenu,
} from "./ThumbnailMenu";
import { CloudWorkspace, api, portableDeck } from "./cloud";
import { thumbnailLabel } from "./ThumbnailFooter";
import { CloudPanel } from "./CloudPanel";
import { CloudDocument } from "./CloudContext";
import {
  activeSheet,
  sheetList,
  sheetDeck,
  mergeSheet,
  changeSheet,
  appendSlidesAsRow,
  placeSlidesInRow,
  appendJsonRows,
  extractRowDeck,
} from "./workbook";
import { SheetTabs } from "./SheetTabs";
import { matchesFilter } from "./mapFilter";
import type { MapFilter } from "./mapFilter";
import { DisplayModeContext } from "./StudentTextContext";
import { effectiveDisplayMode } from "./displayMode";
import { studentText } from "./studentText";
const ReleaseHistory = lazy(() => import("./ReleaseHistory"));
const KEY = "vhslide-deck-v1";
function initial(): { deck: Deck; error?: string } {
  try {
    const saved = localStorage.getItem(KEY);
    return { deck: saved ? parseDeck(saved) : sample() };
  } catch {
    return {
      deck: sample(),
      error:
        "保存データを読み込めませんでした。元のデータは上書きせず、サンプルを表示しています。",
    };
  }
}
export default function App() {
  const [boot] = useState(initial);
  const [responseGalleryOpen, setResponseGalleryOpen] = useState(false);
  const [cloud] = useState(() => new CloudWorkspace());
  const [operatePage, setOperatePage] = useState(false);
  useEffect(() => {
    const userId = cloud.user?.id;
    if (!userId) {
      setOperatePage(false);
      return;
    }
    let cancel = false;
    void fetch("/api/stage1/operate-entry")
      .then((response) => {
        if (!cancel) setOperatePage(response.ok);
      })
      .catch(() => {
        if (!cancel) setOperatePage(false);
      });
    return () => {
      cancel = true;
    };
  }, [cloud.user?.id]);
  const [surveyData, setSurveyData] = useState<SurveySlideData>({
    surveys: [],
  });
  const [surveyRefresh, setSurveyRefresh] = useState(0);
  const [workbook, setWorkbookState] = useState(boot.deck);
  const latestWorkbook = useRef(workbook);
  latestWorkbook.current = workbook;
  function setWorkbook(next: Deck) {
    latestWorkbook.current = next;
    setWorkbookState(next);
  }
  const deck = useMemo(() => sheetDeck(workbook), [workbook]);
  function setDeck(next: Deck) {
    setWorkbook(mergeSheet(latestWorkbook.current, next));
  }
  const [viewFilters, setViewFilters] = useState<
    Record<string, { filter?: MapFilter; editor: boolean }>
  >({});
  const currentSheetId = activeSheet(workbook).id;
  const forceAssigned =
    !!cloud.active && !cloud.isHost && !!workbook.restrictGuests;
  // Students' wording mode (0.207.0): the work's setting, else the
  // environment default; the host keeps the normal wording.
  const displayMode = effectiveDisplayMode({
    inWork: !!cloud.active,
    host: cloud.isHost,
    workMode: workbook.displayMode,
    environment: cloud.defaultDisplayMode,
    teacherFollowsEasy: workbook.teacherFollowsEasy,
  });
  const followLocked = !!cloud.active && !cloud.isHost && cloud.follow.active;
  const amFollowPresenter =
    followLocked &&
    cloud.follow.active &&
    !!cloud.follow.presenter &&
    cloud.follow.presenter.id === cloud.user?.id;
  useFollowLock(followLocked, amFollowPresenter);
  const rawSheetFilter = useMemo(
    () =>
      forceAssigned
        ? {
            editor: true,
            filter: { ids: [], rows: [], columns: [], assigned: true },
          }
        : viewFilters[currentSheetId],
    [forceAssigned, viewFilters, currentSheetId],
  );
  const sheetFilter = useMemo(
    () =>
      rawSheetFilter?.filter
        ? {
            ...rawSheetFilter,
            filter: resolveMapFilter(
              workbook,
              currentSheetId,
              rawSheetFilter.filter,
              cloud.active ? cloud.access : hostAccess(),
            ).filter,
          }
        : rawSheetFilter,
    [rawSheetFilter, workbook, currentSheetId, cloud.access, cloud.active?.id],
  );
  const mapScope = useMemo<PageScope>(
    () =>
      rawSheetFilter?.filter
        ? {
            kind: "filter",
            sheetId: currentSheetId,
            filter: rawSheetFilter.filter,
          }
        : { kind: "sheet", sheetId: currentSheetId },
    [rawSheetFilter?.filter, currentSheetId],
  );
  const mapResolvedScope = useMemo(
    () =>
      resolvePageScope(
        workbook,
        mapScope,
        cloud.active ? cloud.access : hostAccess(),
      ),
    [workbook, mapScope, cloud.access, cloud.active?.id],
  );
  const filterEditor = sheetFilter?.editor ?? true;
  const editorFiltered = !!sheetFilter?.filter && filterEditor;
  const studentView = !!cloud.active && !cloud.isHost;
  const navigationDeck = useMemo(
    () => {
      let slides = deck.slides;
      if (editorFiltered)
        slides = slides.filter((s) => matchesFilter(s, sheetFilter!.filter!));
      if (studentView)
        slides = slides.filter((s) => !isSlideHidden(deck, s));
      return slides === deck.slides ? deck : { ...deck, slides };
    },
    [deck, editorFiltered, sheetFilter?.filter, studentView],
  );
  const studentMapDeck = useMemo(
    () => (studentView ? studentDeck(deck) : deck),
    [deck, studentView],
  );
  const latestNavigationDeck = useRef(navigationDeck);
  latestNavigationDeck.current = navigationDeck;
  function setMapFilter(filter?: MapFilter) {
    const id = activeSheet(workbook).id;
    setViewFilters((previous) => ({
      ...previous,
      [id]: {
        editor: previous[id]?.editor ?? true,
        filter: filter
          ? bindMapFilter(latestWorkbook.current, id, filter)
          : undefined,
      },
    }));
  }
  function setFilterEditor(editor: boolean) {
    const id = activeSheet(workbook).id;
    setViewFilters((previous) => ({
      ...previous,
      [id]: { ...previous[id], editor },
    }));
  }
  const [, cloudChanged] = useState(0);
  const [past, setPast] = useState<Deck[]>([]),
    [future, setFuture] = useState<Deck[]>([]);
  const [view, setView] = useState<
    "map" | "editor" | "present" | "console" | "record"
  >("map");

  const [mapToolbarHost, setMapToolbarHost] = useState<HTMLDivElement | null>(
    null,
  );
  const [backupOpen, setBackupOpen] = useState(false);
  const [importChoice, setImportChoice] = useState<{
    slides: Slide[];
    target: { sheetId: string; y: number };
    isPdf: boolean;
  } | null>(null);
  const [toolsOpen, setToolsOpen] = useState<SlideAction>();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  type FitRequest = {
    ids: string[];
    label: string;
    mode: PresentationSession["mode"];
    startId?: string;
    withNotes?: boolean;
  };
  const [fitRequest, setFitRequest] = useState<FitRequest>();
  const [deferredFit, setDeferredFit] = useState<FitRequest>();
  const [pdfResume, setPdfResume] = useState<{
    scope: PageScope;
    ids: string[];
  }>();
  const [presentation, setPresentation] = useState<PresentationSession>();
  const [speakerLaunch, setSpeakerLaunch] = useState<SpeakerLaunch>();
  const [pendingPresentationLink, setPendingPresentationLink] =
    useState<string>();
  const [mapReturnScroll, setMapReturnScroll] = useState<{
    token: number;
    left: number;
    top: number;
  }>();
  const presentationMissing = useRef(new Set<string>());
  const followPolicy = useRef({
    restricted: forceAssigned,
    access: cloud.access,
    wasFollowing: false,
    pending: false,
  });
  useEffect(() => {
    const p = followPolicy.current,
      changed = p.restricted !== forceAssigned || p.access !== cloud.access;
    p.restricted = forceAssigned;
    p.access = cloud.access;
    if (followLocked) {
      p.wasFollowing = true;
      p.pending ||= changed;
      return;
    }
    if (p.wasFollowing) {
      p.wasFollowing = false;
      const pending = p.pending;
      p.pending = false;
      if (!pending) return;
      const original = latestWorkbook.current.slides.find(
        (s) => s.id === activeId,
      );
      if (
        forceAssigned &&
        original &&
        canEdit(cloud.access, original, latestWorkbook.current)
      )
        return;
    }
    if (forceAssigned) {
      setView("map");
      setPresentation(undefined);
      setToolsOpen(undefined);
    }
  }, [forceAssigned, cloud.access, followLocked]);
  const editorScope = useMemo<PageScope>(
    () =>
      editorFiltered || mapScope.kind === "sheet"
        ? mapScope
        : { kind: "sheet", sheetId: currentSheetId },
    [editorFiltered, mapScope, currentSheetId],
  );
  const actionScope = view === "editor" ? editorScope : mapScope;
  const actionResolvedScope = useMemo(
    () =>
      actionScope === mapScope
        ? mapResolvedScope
        : resolvePageScope(
            workbook,
            actionScope,
            cloud.active ? cloud.access : hostAccess(),
          ),
    [
      workbook,
      actionScope,
      mapScope,
      mapResolvedScope,
      cloud.access,
      cloud.active?.id,
    ],
  );
  const localHistoryTime = useRef(0);
  const [historyPending, setHistoryPending] = useState(false);
  const [activeId, setActiveId] = useState(deck.slides[0].id),
    [selected, setPrimarySelected] = useState<string>();
  const [selectionIds, setSelectionIds] = useState<string[]>([]);
  const [objectClipboard, setObjectClipboard] = useState<{
    token: string;
    deckId: string;
    userId: string;
    slideIds: string[];
    sourceSlideId: string;
    elements: Element[];
    pastes: number;
  }>();
  const clipboardRef = useRef(objectClipboard);
  clipboardRef.current = objectClipboard;
  const worksheetHandle = useRef<WorksheetHandle | null>(null);
  const separatingFields = useRef(false);
  function setSelected(id?: string) {
    setPrimarySelected(id);
    setSelectionIds(id ? [id] : []);
  }
  function selectObjects(id?: string, additive = false, inside = false) {
    if (!id) return setSelected();
    const ids = inside ? [id] : expandGroups(slide.elements, [id]);
    const previous = additive ? expandGroups(slide.elements, selectionIds) : [];
    const next =
      additive && ids.every((i) => previous.includes(i))
        ? previous.filter((i) => !ids.includes(i))
        : [...new Set([...previous, ...ids])];
    setSelectionIds(next);
    setPrimarySelected(next.includes(id) ? id : next.at(-1));
  }
  const [objectTrail, setObjectTrail] = useState<{ slideId: string }[]>([]);
  const [notice, setNotice] = useState(boot.error ?? "");
  const [noticeLibrary, setNoticeLibrary] = useState(false);
  const [lessonImport, setLessonImport] = useState<LessonImportState | null>(
    null,
  );
  const [cloudInitialTab, setCloudInitialTab] = useState<
    "library" | undefined
  >();
  const fileOpenEpoch = useRef(0);
  const [saveStatus, setSaveStatus] = useState("この端末に自動保存");
  const [protectSaved, setProtectSaved] = useState(!!boot.error);
  const [help, setHelp] = useState(false);
  const helpClose = useRef<HTMLButtonElement>(null);
  const helpOpener = useRef<HTMLElement | null>(null);
  const updatesOpener = useRef<HTMLElement | null>(null);
  function restoreSecondaryFocus(source: HTMLElement | null) {
    requestAnimationFrame(() => {
      const target = source?.isConnected
        ? source
        : document.querySelector<HTMLElement>(
            '.action-menu-trigger[aria-label="ヘルプ"]',
          );
      target?.focus({ preventScroll: true });
    });
  }
  function closeHelp() {
    setHelp(false);
    restoreSecondaryFocus(helpOpener.current);
  }
  function toggleHelp() {
    if (help) {
      closeHelp();
      return;
    }
    helpOpener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setHelp(true);
  }
  useEffect(() => {
    if (help) helpClose.current?.focus({ preventScroll: true });
  }, [help]);
  const [updatesOpen, setUpdatesOpen] = useState(
    () => location.hash === "#updates",
  );
  const [deckSizeOpen, setDeckSizeOpen] = useState(false);
  useEffect(() => {
    const sync = () => setUpdatesOpen(location.hash === "#updates");
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  const previousUpdatesOpen = useRef(updatesOpen);
  useEffect(() => {
    if (previousUpdatesOpen.current && !updatesOpen)
      restoreSecondaryFocus(updatesOpener.current);
    previousUpdatesOpen.current = updatesOpen;
  }, [updatesOpen]);
  function openUpdates() {
    updatesOpener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    history.pushState(
      null,
      "",
      `${location.pathname}${location.search}#updates`,
    );
    setUpdatesOpen(true);
  }
  function closeUpdates() {
    history.replaceState(null, "", `${location.pathname}${location.search}`);
    setUpdatesOpen(false);
  }

  const [preferences, setPreferences] = useWorkspacePreferences();
  const [mapScale, setMapScale] = useState(
    () => closestZoom(preferences.zoomSteps) / 100,
  );
  const [flight, setFlight] = useState<WorkspaceFlight>();
  const [moving, setMoving] = useState<GridMove>();
  const [thumbnailMenu, setThumbnailMenu] = useState<ThumbnailMenuState>();
  const [direction, setDirection] = useState("right");
  const jsonRef = useRef<HTMLInputElement>(null),
    jsonAppendRef = useRef<HTMLInputElement>(null),
    pptxRowRef = useRef<HTMLInputElement>(null),
    imageRef = useRef<HTMLInputElement>(null);
  const presenting = useMemo(
    () =>
      presentation
        ? presentationState(
            forceAssigned
              ? {
                  ...workbook,
                  slides: workbook.slides.filter((s) =>
                    canEdit(cloud.access, s, workbook),
                  ),
                }
              : workbook,
            presentation,
            activeId,
            objectTrail.length > 0,
          )
        : undefined,
    [
      workbook,
      presentation,
      activeId,
      objectTrail.length,
      forceAssigned,
      cloud.access,
    ],
  );
  const emptyRestrictedSlide = useMemo(() => blank(0, 0), []);
  const slide =
    forceAssigned && !navigationDeck.slides.length
      ? emptyRestrictedSlide
      : ((view === "present" ? presenting?.slide : undefined) ??
        (view === "editor"
          ? (navigationDeck.slides.find((s) => s.id === activeId) ??
            navigationDeck.slides[0])
          : deck.slides.find((s) => s.id === activeId)) ??
        deck.slides[0]);
  useEffect(() => {
    const valid = new Set(slide.elements.map((e) => e.id));
    if (selectionIds.some((id) => !valid.has(id))) {
      const next = selectionIds.filter((id) => valid.has(id));
      setSelectionIds(next);
      setPrimarySelected(next.at(-1));
    }
  }, [slide.id, slide.elements, selectionIds]);
  const latestDeck = useRef(deck);
  latestDeck.current = deck;
  const latestSlideId = useRef(slide.id);
  latestSlideId.current = slide.id;
  cloud.onState = () => cloudChanged((revision) => revision + 1);
  cloud.onDeck = (shared, reset) => {
    let preferences: Partial<Deck> = latestWorkbook.current;
    if (reset) {
      setViewFilters({});
      setFitRequest(undefined);
      setDeferredFit(undefined);
      setPdfResume(undefined);
      setMapReturnScroll(undefined);
      try {
        preferences = parseDeck(
          localStorage.getItem(`vhslide-cloud-deck:${cloud.active!.id}`) ?? "",
        );
      } catch {
        preferences = {};
      }
      setPast([]);
      setFuture([]);
      setSelected(undefined);
      setView("map");
      setActiveId(shared.slides[0].id);
    }
    const next = {
      ...shared,
      rowSelections: preferences.rowSelections,
      linkedRows: preferences.linkedRows,
      activeSheetId: preferences.activeSheetId,
    };
    setWorkbook(next);
  };
  useEffect(() => {
    cloud.onState = () => cloudChanged((revision) => revision + 1);
    void cloud.initialize();
    return () => {
      cloud.onState = () => {};
      cloud.dispose();
    };
  }, [cloud]);
  function returnToLocal() {
    if (
      cloud.active &&
      (cloud.saveSnapshot.notesDirty ||
        cloud.saveSnapshot.notesFailed ||
        cloud.saveSnapshot.notesSaving)
    ) {
      notify(
        "付箋の保存が完了していません。再試行してから作品を切り替えてください。JSONには付箋は含まれません。",
      );
      return false;
    }
    cloud.detach();
    setViewFilters({});
    setFitRequest(undefined);
    setDeferredFit(undefined);
    setPdfResume(undefined);
    setMapReturnScroll(undefined);
    const next = initial().deck;
    setWorkbook(next);
    setPast([]);
    setFuture([]);
    setActiveId(next.slides[0].id);
    setSelected(undefined);
    setView("map");
    cloud.panel = false;
    cloud.onState();
    return true;
  }
  function commitWorkbook(
    next: Deck,
    before = latestWorkbook.current,
    historyReady = false,
  ) {
    try {
      const previous = latestWorkbook.current;
      if (next.slides.length > MAX_SLIDES)
        throw new Error(`作品全体で${MAX_SLIDES}ページまでです。`);
      serializeDeck(next);
      if (cloud.doc) next = cloud.apply(before, next);
      else {
        const deleted = previous.slides.some(
          (s) => !next.slides.some((t) => t.id === s.id),
        );
        if (deleted && !historyReady) {
          setHistoryPending(true);
          let timer: ReturnType<typeof setTimeout>;
          const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
              () =>
                reject(
                  new Error(
                    "保存に時間がかかっています。もう一度操作してください。",
                  ),
                ),
              10000,
            );
          });
          void Promise.race([saveLocalVersion(previous, "削除する前"), timeout])
            .then(() => {
              if (latestWorkbook.current !== previous) {
                notify(
                  "保存中に作品が変わりました。削除をもう一度操作してください。",
                );
                return;
              }
              commitWorkbook(next, before, true);
            })
            .catch((error) =>
              notify(
                `削除を中止しました。版を保存できません。${error.message}`,
              ),
            )
            .finally(() => {
              clearTimeout(timer);
              setHistoryPending(false);
            });
          return true;
        }
        if (!historyReady && Date.now() - localHistoryTime.current >= 300_000) {
          localHistoryTime.current = Date.now();
          void saveLocalVersion(previous, "自動保存").catch((error) =>
            notify(`版を保存できませんでした。${error.message}`),
          );
        }
        setPast((p) => [...p.slice(-39), previous]);
      }
      setFuture([]);
      setWorkbook(next);
      latestDeck.current = sheetDeck(next);
      return true;
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  }
  function commit(next: Deck, basedOn = deck) {
    try {
      return commitWorkbook(
        mergeSheet(latestWorkbook.current, next),
        mergeSheet(latestWorkbook.current, basedOn),
      );
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  }
  function changeFooter(id: string, text: string) {
    const book = latestWorkbook.current,
      page = book.slides.find((s) => s.id === id);
    if (!page || !cloud.canEdit(page)) return;
    commitWorkbook({
      ...book,
      slides: book.slides.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s };
        if (text) next.footerLabel = text;
        else delete next.footerLabel;
        return next;
      }),
    });
  }
  function selectSheet(id: string) {
    if (followLocked) return;
    setMapReturnScroll(undefined);
    const next = { ...latestWorkbook.current, activeSheetId: id };
    setWorkbook(next);
    setActiveId(sheetDeck(next).slides[0].id);
    setSelected(undefined);
    setMoving(undefined);
    setThumbnailMenu(undefined);
    setFlight(undefined);
  }
  function sheetAction(
    action: Parameters<typeof changeSheet>[1],
    id: string,
    name?: string,
  ) {
    if (!cloud.isHost) {
      notify("シートの設定はホストだけが変更できます。");
      return false;
    }
    try {
      const next = changeSheet(latestWorkbook.current, action, id, name);
      const switched =
        activeSheet(next).id !== activeSheet(latestWorkbook.current).id;
      if (next === latestWorkbook.current) return true;
      if (!commitWorkbook(next)) return false;
      if (switched) {
        setActiveId(sheetDeck(next).slides[0].id);
        setSelected(undefined);
        setMoving(undefined);
        setFlight(undefined);
      }
      return true;
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  }
  const editorNavigationActive = useRef(false);
  function selectEditorPage(id: string) {
    if (followLocked) return;
    editorNavigationActive.current = true;
    const next = latestDeck.current.linkedRows
      ? latestDeck.current
      : rememberRowPage(latestDeck.current, id);
    latestDeck.current = next;
    setDeck(next);
    setActiveId(id);
    setSelected(undefined);
  }
  function switchWorkspace(
    destination: "map" | "editor",
    id = slide.id,
    from?: DOMRect,
  ) {
    if (
      destination === "editor" &&
      (editorFiltered || studentView) &&
      !navigationDeck.slides.some((s) => s.id === id)
    ) {
      if (!navigationDeck.slides.length) {
        notify(
          studentView && !editorFiltered
            ? "表示できるページがありません。"
            : "フィルタ対象のページがありません。マップで条件を変更してください。",
        );
        return;
      }
      id = navigationDeck.slides[0].id;
    }
    setMapReturnScroll(undefined);
    const target = deck.slides.find((page) => page.id === id);
    const source =
      from ??
      (view === "map"
        ? document.querySelector(
            `[data-page-id="${CSS.escape(id)}"] .thumbnail`,
          )
        : document.querySelector(".editor-pager")
      )?.getBoundingClientRect();
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.isContentEditable)
      active.blur();
    flushSync(() => {
      if (destination === "editor") selectEditorPage(id);
      else setActiveId(id);
      setView(destination);
      setSelected(undefined);
      setMoving(undefined);
      setThumbnailMenu(undefined);
      if (
        source &&
        target &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        setFlight({ slide: target, from: source, destination });
      else setFlight(undefined);
    });
  }
  function navigateEditor(dx: number, dy: number) {
    if (followLocked) return;
    const current =
      latestNavigationDeck.current.slides.find((s) => s.id === activeId) ??
      latestNavigationDeck.current.slides[0];
    if (!current) return undefined;
    const next = editorNeighbor(latestNavigationDeck.current, current, dx, dy);
    if (next) selectEditorPage(next.id);
    return next;
  }
  function toggleLinkedRows() {
    const current = latestDeck.current;
    const restored = current.linkedRows ? rowPage(current, slide.y) : undefined;
    if (!commit({ ...current, linkedRows: !current.linkedRows }, current))
      return;
    if (
      restored &&
      (!editorFiltered ||
        navigationDeck.slides.some((s) => s.id === restored.id))
    )
      setActiveId(restored.id);
    setSelected(undefined);
  }
  const openThumbnailMenu: OpenThumbnailMenu = (event, target) => {
    event.preventDefault();
    event.stopPropagation();
    const trigger = event.currentTarget;
    const box = trigger.getBoundingClientRect();
    setThumbnailMenu({
      ...target,
      trigger,
      left: event.clientX || box.left,
      top: event.clientY || box.bottom,
    });
    setMoving(undefined);
  };
  // Page and row duplication go through the same field separation as
  // element duplication (0.177.0): the copies' worksheet answer fields
  // are registered as new fields and rebound, so their answers do not
  // merge with the originals'. Host-only, for the same reason (field
  // registration needs the host); other editors keep the plain copy.
  async function duplicatePageOrRow(
    action: Extract<
      ThumbnailAction,
      { kind: "duplicate-page" | "duplicate-row" }
    >,
  ) {
    const deckId = cloud.active?.id;
    const before = latestDeck.current;
    let next: Deck;
    try {
      if (action.kind === "duplicate-page")
        next = duplicateSlide(before, action.id);
      else next = duplicateRowGroup(before, action.y, action.count ?? 1);
    } catch (error) {
      notify((error as Error).message);
      return;
    }
    const beforeIds = new Set(before.slides.map((s) => s.id));
    const newElements = next.slides
      .filter((s) => !beforeIds.has(s.id))
      .flatMap((s) => s.elements);
    separatingFields.current = true;
    let rebound: Element[];
    try {
      rebound = await separateDuplicatedFields(
        newElements,
        new Set(newElements.map((e) => e.id)),
      );
    } catch (error) {
      return notify(
        error instanceof Error && error.message
          ? error.message
          : "回答欄を複製できませんでした。元のワークシートを確認してください。",
      );
    } finally {
      separatingFields.current = false;
    }
    // The deck moved on while the new fields were being registered
    // (another edit landed): dropping the copy is safer than
    // overwriting the newer state with this stale derivation.
    if (cloud.active?.id !== deckId || latestDeck.current !== before)
      return notify("作品が変更されたため、複製を取り消しました。");
    const byId = new Map(rebound.map((e) => [e.id, e]));
    next = {
      ...next,
      slides: next.slides.map((s) => ({
        ...s,
        elements: s.elements.map((e) => byId.get(e.id) ?? e),
      })),
    };
    const chosen =
      action.kind === "duplicate-page"
        ? next.slides.at(-1)
        : (rowPage(next, action.y + 1, slide.x) ??
          rowPage(next, action.y + 1));
    if (chosen) next = rememberRowPage(next, chosen.id);
    if (!commit(next, before)) return;
    if (chosen) setActiveId(chosen.id);
    setSelected(undefined);
    editorNavigationActive.current = true;
    notify("複製しました。「もとに戻す」で戻せます。");
  }
  function thumbnailAction(action: ThumbnailAction) {
    try {
      const current = latestDeck.current;
      if (action.kind === "export-row-json") {
        void downloadRowJson(action.y);
        return;
      }
      if (
        (action.kind === "duplicate-page" ||
          action.kind === "duplicate-row") &&
        cloud.active &&
        cloud.isHost
      ) {
        const deckId = cloud.active.id;
        const sources =
          action.kind === "duplicate-page"
            ? current.slides.filter((s) => s.id === action.id)
            : current.slides.filter((s) => s.y === action.y);
        const hasFields = sources.some((s) =>
          s.elements.some(
            (e) =>
              e.responseField?.source === "worksheet" &&
              e.responseField.deckId === deckId,
          ),
        );
        if (hasFields) {
          if (separatingFields.current)
            return notify(
              "別の複製を処理中です。終わってからもう一度お試しください。",
            );
          void duplicatePageOrRow(action);
          return;
        }
      }
      if (
        action.kind === "toggle-page-hidden" ||
        action.kind === "toggle-row-hidden"
      ) {
        if (cloud.active && !cloud.isHost) {
          notify("非表示の切り替えはホストだけができます。");
          return;
        }
        if (action.kind === "toggle-page-hidden") {
          const target = current.slides.find((s) => s.id === action.id);
          if (!target) return;
          const next: Deck = {
            ...current,
            slides: current.slides.map((s) => {
              if (s.id !== action.id) return s;
              if (!target.hidden) return { ...s, hidden: true };
              const { hidden: _hidden, ...rest } = s;
              return rest;
            }),
          };
          if (!commit(next, current)) return;
          notify(
            target.hidden
              ? "生徒に表示します。"
              : "生徒から隠しました。",
          );
          return;
        }
        const sheet = activeSheet(current),
          hidden: Record<string, boolean> = { ...(sheet.hiddenRows ?? {}) },
          was = hidden[String(action.y)] === true;
        if (was) delete hidden[String(action.y)];
        else hidden[String(action.y)] = true;
        const next: Deck = {
          ...current,
          sheets: sheetList(current).map((sh) =>
            sh.id === sheet.id
              ? {
                  ...sh,
                  hiddenRows: Object.keys(hidden).length ? hidden : undefined,
                }
              : sh,
          ),
        };
        if (!commit(next, current)) return;
        notify(
          was
            ? "この段を生徒に表示します。"
            : "この段を生徒から隠しました。",
        );
        return;
      }
      let next: Deck;
      let chosen: Slide | undefined;
      if (action.kind === "duplicate-page") {
        next = duplicateSlide(current, action.id);
        chosen = next.slides.at(-1);
      } else if (action.kind === "duplicate-row") {
        next = duplicateRowGroup(current, action.y, action.count ?? 1);
        chosen =
          rowPage(next, action.y + 1, slide.x) ?? rowPage(next, action.y + 1);
      } else if (action.kind === "delete-column") {
        if (!cloud.isHost) throw new Error("列の削除はホストだけができます。");
        if (action.x < 0 || action.x >= bounds(current).cols)
          throw new Error(
            "削除する列が見つかりません。もう一度選んでください。",
          );
        const count = current.slides.filter((s) => s.x === action.x).length;
        if (
          !window.confirm(
            `${action.x + 1}列目を削除します。\nこのシートの全行（フィルタで非表示のページを含む）の${count}ページが削除され、右の列は左へ詰まります。\n実行しますか？`,
          )
        )
          return;
        next = batchAxes(current, "columns", "delete", action.x, 1);
        chosen =
          next.slides.find((s) => s.id === slide.id) ??
          next.slides.find((s) => s.y === slide.y && s.x === action.x) ??
          rowPage(next, slide.y) ??
          next.slides[0];
      } else if (action.kind === "delete-page-shift") {
        const target = current.slides.find((s) => s.id === action.id);
        next = removePageShiftLeft(current, action.id);
        chosen =
          (target &&
            next.slides.find(
              (s) =>
                (s.sheetId ?? "main") === (target.sheetId ?? "main") &&
                s.y === target.y &&
                s.x === target.x,
            )) ??
          next.slides.find((s) => s.id === slide.id) ??
          (target ? rowPage(next, target.y, target.x) : undefined) ??
          next.slides[0];
      } else if (action.kind === "delete-empty-shift") {
        next = removeEmptyCellShiftLeft(
          current,
          activeSheet(current).id,
          action.x,
          action.y,
        );
        chosen = next.slides.find((s) => s.id === slide.id) ?? next.slides[0];
      } else {
        next =
          action.kind === "delete-page"
            ? removeSelectedPages(current, [action.id])
            : removeRowGroup(current, action.y);
        chosen =
          next.slides.find((s) => s.id === slide.id) ??
          rowPage(next, Math.min(slide.y, bounds(next).rows - 1), slide.x) ??
          next.slides[0];
      }
      if (chosen) next = rememberRowPage(next, chosen.id);
      if (!commit(next, current)) return;
      setActiveId(chosen!.id);
      setSelected(undefined);
      editorNavigationActive.current = true;
      notify(
        action.kind.startsWith("duplicate")
          ? "複製しました。「もとに戻す」で戻せます。"
          : action.kind === "delete-page-shift"
            ? "削除して、右のページを左に詰めました。「もとに戻す」で戻せます。"
            : action.kind === "delete-empty-shift"
              ? "空のページを削除して、右のページを左に詰めました。「もとに戻す」で戻せます。"
              : cloud.isHost
            ? "削除しました。「もとに戻す」で戻せます。"
            : "削除しました。削除済みの画像・付箋を戻す場合はホストに依頼してください。",
      );
    } catch (error) {
      notify((error as Error).message);
    }
  }
  useEffect(() => setThumbnailMenu(undefined), [view, deck]);
  function moveEditorItem(
    source: { kind: "row"; y: number } | { kind: "page"; id: string },
    x: number,
    y: number,
    mode: "swap" | "insert" = "swap",
  ) {
    try {
      const current = latestDeck.current;
      let next =
        source.kind === "row"
          ? mode === "insert"
            ? insertMovedRowGroup(current, source.y, y)
            : swapRowGroups(current, source.y, y)
          : mode === "insert"
            ? insertMovedPage(current, source.id, x, y)
            : movePage(current, source.id, x, y);
      if (next === current) return false;
      const chosen = source.kind === "page" ? source.id : activeId;
      next = rememberRowPage(next, chosen);
      if (!commit(next, current)) return false;
      if (source.kind === "page") {
        setActiveId(source.id);
        setSelected(undefined);
      }
      return true;
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  }
  function undo() {
    if (cloud.undoManager) {
      cloud.undoManager.undo();
      return;
    }
    if (!past.length) return;
    setFuture((f) => [workbook, ...f]);
    setWorkbook(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  }
  function redo() {
    if (cloud.undoManager) {
      cloud.undoManager.redo();
      return;
    }
    if (!future.length) return;
    setPast((p) => [...p, workbook]);
    setWorkbook(future[0]);
    setFuture((f) => f.slice(1));
  }
  function updateSlide(patch: Partial<Slide>) {
    commit({
      ...deck,
      slides: deck.slides.map((s) =>
        s.id === slide.id
          ? {
              ...s,
              ...patch,
              ...(patch.elements
                ? { elements: resolveConnections(patch.elements) }
                : {}),
            }
          : s,
      ),
    });
  }
  function updateElement(patch: Partial<Element>) {
    updateSlide({
      elements: resolveConnections(slide.elements).map((e) =>
        e.id === selected
          ? {
              ...e,
              ...patch,
              ...(patch.textAlign && e.richText && patch.richText === undefined
                ? { richText: alignRichParagraphs(e.richText, patch.textAlign) }
                : {}),
            }
          : e,
      ),
    });
  }
  function arrangeObjects(action: Arrange) {
    updateSlide({
      elements: arrangeStructured(slide.elements, selectionIds, action),
    });
  }
  function matchObjectSizes(referenceId: string, mode: MatchSize) {
    const result = matchStructuredSizes(
      slide.elements,
      selectionIds,
      referenceId,
      mode,
    );
    if (result.error) return notify(result.error);
    updateSlide({ elements: result.elements });
    if (result.moved) notify("スライド内に収まるよう、位置を調整しました。");
  }
  // Duplicating a worksheet answer field must not clone its identity:
  // answers are keyed by field id, so a verbatim copy would merge the
  // two fields' answers. Register a fresh field (same definition, new
  // id, label + （コピー）) in the same worksheet for every duplicated
  // element and rebind the copy to it — the same separation the
  // sidebar's 「別の回答項目として複製」 performs by hand. Host-only,
  // like that tool; other editors keep the previous behaviour.
  async function separateDuplicatedFields(
    elements: Element[],
    onlyIds: Set<string>,
  ): Promise<Element[]> {
    const deckId = cloud.active?.id;
    if (!deckId || !cloud.isHost) return elements;
    const targets = elements.filter(
      (e) =>
        onlyIds.has(e.id) &&
        e.responseField?.source === "worksheet" &&
        e.responseField.deckId === deckId,
    );
    if (!targets.length) return elements;
    const sheets = worksheetHandle.current?.sheets() ?? [];
    // 事前確認：複製で増える項目がワークシートの上限を超える場合は、
    // 1件も登録する前に断る。途中で失敗すると、登録済みの
    // 「（コピー）」項目だけがワークシートに残ってしまうため。
    const perSheet = new Map<string, number>();
    for (const e of targets) {
      const b = e.responseField;
      if (b?.source === "worksheet")
        perSheet.set(b.worksheetId, (perSheet.get(b.worksheetId) ?? 0) + 1);
    }
    for (const [sheetId, count] of perSheet) {
      const sheet = sheets.find((s) => s.id === sheetId);
      if (sheet && sheet.fields.length + count > WORKSHEET_FIELD_MAX)
        throw new Error(
          `ワークシートの入力欄が上限（${WORKSHEET_FIELD_MAX}件）を超えるため、複製できませんでした。`,
        );
    }
    const rebound = new Map<string, Element>();
    const added = new Map<string, string[]>();
    let latest: WorksheetView[] | undefined;
    try {
      for (const e of targets) {
        const b = e.responseField;
        if (!b || b.source !== "worksheet") continue;
        const current =
          sheets
            .find((s) => s.id === b.worksheetId)
            ?.fields.find((f) => f.id === b.field.id) ?? b.field;
        const field: WorksheetField = {
          ...current,
          id: crypto.randomUUID(),
          label: (current.label + "（コピー）").slice(0, 200),
        };
        const data = await api<{ worksheets: WorksheetView[] }>(
          `/api/decks/${deckId}/worksheets/${b.worksheetId}/field`,
          { method: "POST", body: JSON.stringify({ field }) },
        );
        latest = data.worksheets;
        const list = added.get(b.worksheetId) ?? [];
        list.push(field.id);
        added.set(b.worksheetId, list);
        rebound.set(e.id, { ...e, responseField: { ...b, field } });
      }
    } catch {
      // 失敗時は、登録済みの項目を取り消してワークシートを元の状態に
      // 戻す（複製の途中で増えた「（コピー）」項目を残さない）。
      let rollbackFailed = false;
      for (const [sheetId, fieldIds] of added) {
        try {
          const view = (latest ?? sheets).find((s) => s.id === sheetId);
          if (!view) continue;
          const expected: WorksheetDefinition = {
            title: view.title,
            description: view.description,
            fontSize: view.fontSize,
            modalLayout: view.modalLayout,
            fields: view.fields,
            sections: view.sections,
          };
          const remaining = expected.fields.filter(
            (f) => !fieldIds.includes(f.id),
          );
          const originalSections =
            sheets.find((s) => s.id === sheetId)?.sections ?? [];
          const definition: WorksheetDefinition = {
            ...expected,
            fields: remaining,
            sections: expected.sections?.filter(
              (s) =>
                remaining.some((f) => f.sectionId === s.id) ||
                originalSections.some((o) => o.id === s.id),
            ),
          };
          const data = await api<{ worksheets: WorksheetView[] }>(
            `/api/decks/${deckId}/worksheets/${sheetId}/edit`,
            {
              method: "POST",
              body: JSON.stringify({ expected, definition }),
            },
          );
          latest = data.worksheets;
        } catch {
          // 取り消し自体の失敗は、元の失敗の報告を妨げない。ただし
          // 項目が残った可能性は、利用者に伝わるようにする。
          rollbackFailed = true;
        }
      }
      if (latest) worksheetHandle.current?.update(latest);
      throw new Error(
        rollbackFailed
          ? "回答欄を複製できませんでした。「（コピー）」の入力欄が残っている場合があります。ワークシートを確認してください。"
          : "回答欄を複製できませんでした。元のワークシートを確認してください。",
      );
    }
    if (latest) worksheetHandle.current?.update(latest);
    return elements.map((e) => rebound.get(e.id) ?? e);
  }
  async function duplicateSelection() {
    if (separatingFields.current) return;
    const result = duplicateObjects(slide.elements, selectionIds);
    if (result.elements.length > 200)
      return notify("1ページの要素は200個までです。");
    const slideId = slide.id,
      deckId = cloud.active?.id;
    separatingFields.current = true;
    let elements = result.elements;
    try {
      elements = await separateDuplicatedFields(
        result.elements,
        new Set(result.ids),
      );
    } catch (error) {
      return notify(
        error instanceof Error && error.message
          ? error.message
          : "回答欄を複製できませんでした。元のワークシートを確認してください。",
      );
    } finally {
      separatingFields.current = false;
    }
    if (latestSlideId.current !== slideId || cloud.active?.id !== deckId)
      return notify("ページが切り替わったため、複製を取り消しました。");
    const current = latestWorkbook.current;
    const page = current.slides.find((s) => s.id === slideId);
    if (!page) return;
    const copies = elements.filter((e) => result.ids.includes(e.id));
    if (page.elements.length + copies.length > 200)
      return notify("1ページの要素は200個までです。");
    const next = {
      ...current,
      slides: current.slides.map((s) =>
        s.id === slideId
          ? {
              ...s,
              elements: resolveConnections([...page.elements, ...copies]),
            }
          : s,
      ),
    };
    if (!commitWorkbook(next, current))
      return notify("複製できませんでした。");
    setSelectionIds(result.ids);
    setPrimarySelected(result.ids.at(-1));
  }
  function deleteSelection() {
    updateSlide({
      elements: removeObjects(slide.elements, selectionIds),
    });
    setSelected(undefined);
  }
  function moveElementsToSlide(targetSlideId: string, elements: Element[]) {
    const target = workbook.slides.find((s) => s.id === targetSlideId);
    if (!target || target.id === slide.id || !elements.length) return false;
    if (!cloud.canEdit(slide)) return false;
    if (!cloud.canEdit(target)) {
      notify("移動先のスライドを編集する権限がありません。");
      return false;
    }
    const ids = elements.map((e) => e.id);
    const moving = slide.elements.filter((e) => ids.includes(e.id));
    if (!moving.length) return false;
    if (target.elements.length + moving.length > 200) {
      notify("移動先のページの要素は200個までです。");
      return false;
    }
    const next = {
      ...workbook,
      slides: workbook.slides.map((s) =>
        s.id === slide.id
          ? { ...s, elements: s.elements.filter((e) => !ids.includes(e.id)) }
          : s.id === target.id
            ? { ...s, elements: [...s.elements, ...moving] }
            : s,
      ),
    };
    if (!commitWorkbook(next)) return false;
    selectEditorPage(target.id);
    setSelectionIds(moving.map((e) => e.id));
    setPrimarySelected(moving.at(-1)?.id);
    editorNavigationActive.current = false;
    notify(`「${target.title}」へ移動しました。`);
    return true;
  }
  const [dragMove, setDragMove] = useState<{
    sourceId: string;
    elements: Element[];
  } | null>(null);
  const dragMoveRef = useRef(dragMove);
  dragMoveRef.current = dragMove;
  const [mapDropTargetId, setMapDropTargetId] = useState<string | undefined>(
    undefined,
  );
  const [ghostPoint, setGhostPoint] = useState({ x: 0, y: 0 });
  function startDragMoveToMap(
    elements: Element[],
    point: { x: number; y: number },
  ) {
    if (!elements.length || view !== "editor") return;
    setGhostPoint(point);
    setDragMove({ sourceId: slide.id, elements });
    switchWorkspace("map", slide.id);
  }
  useEffect(() => {
    if (!dragMove) return;
    const targetAt = (event: PointerEvent) => {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const host = hit?.closest?.("[data-drop-slide]");
      return host?.getAttribute("data-drop-slide") ?? undefined;
    };
    const finish = (targetId: string | undefined) => {
      const pending = dragMoveRef.current;
      setDragMove(null);
      setMapDropTargetId(undefined);
      if (!pending) return;
      if (targetId && targetId !== pending.sourceId) {
        if (moveElementsToSlide(targetId, pending.elements))
          switchWorkspace("editor", targetId);
      } else if (targetId === pending.sourceId) {
        switchWorkspace("editor", pending.sourceId);
      } else {
        notify("移動をやめました。");
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      setGhostPoint({ x: event.clientX, y: event.clientY });
      setMapDropTargetId(targetAt(event));
    };
    const onPointerUp = (event: PointerEvent) => finish(targetAt(event));
    const onPointerCancel = () => finish(undefined);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish(undefined);
    };
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerCancel, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("pointercancel", onPointerCancel, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [dragMove]);
  function copyObjectSelection() {
    if (!cloud.canEdit(slide) || !selectionIds.length) return;
    const elements = copyElements(slide.elements, selectionIds, uid);
    if (!elements.length) return;
    const value = {
      token: crypto.randomUUID(),
      deckId: cloud.active?.id ?? "local",
      userId: cloud.user?.id ?? "local",
      slideIds: workbook.slides.map((s) => s.id),
      sourceSlideId: slide.id,
      elements,
      pastes: 0,
    };
    clipboardRef.current = value;
    setObjectClipboard(value);
    return value;
  }
  const clipboardMatches =
    !!objectClipboard &&
    objectClipboard.deckId === (cloud.active?.id ?? "local") &&
    objectClipboard.userId === (cloud.user?.id ?? "local") &&
    workbook.slides.some((s) => objectClipboard.slideIds.includes(s.id));
  const clipboardText = (token: string) => `VHSlide-objects:${token}`;
  function copyObjectsWithButton() {
    const copied = copyObjectSelection();
    if (!copied) return;
    if (!navigator.clipboard?.writeText)
      return notify(
        "コピーしました。貼り付け先で「貼り付け」を押してください。",
      );
    void navigator.clipboard.writeText(clipboardText(copied.token)).then(
      () => notify("コピーしました。別のスライドにも貼り付けできます。"),
      () =>
        notify("コピーしました。貼り付け先で「貼り付け」を押してください。"),
    );
  }
  async function pasteObjectSelection() {
    if (separatingFields.current) return;
    const copied = clipboardRef.current;
    if (
      !copied ||
      copied.deckId !== (cloud.active?.id ?? "local") ||
      copied.userId !== (cloud.user?.id ?? "local") ||
      !workbook.slides.some((s) => copied.slideIds.includes(s.id))
    )
      return notify("コピー元と同じ作品を開いてください。");
    if (!cloud.canEdit(slide))
      return notify("このスライドを編集する権限がありません。");
    if (slide.elements.length + copied.elements.length > 200)
      return notify("1ページの要素は200個までです。");
    const copies = copyElements(
      copied.elements,
      copied.elements.map((e) => e.id),
      uid,
    );
    const offset = Math.min(
      200,
      20 * (copied.pastes + (copied.sourceSlideId === slide.id ? 1 : 0)),
    );
    const placed = offset ? translateElements(copies, offset, offset) : copies;
    const next = { ...copied, pastes: copied.pastes + 1 };
    clipboardRef.current = next;
    setObjectClipboard(next);
    const slideId = slide.id,
      deckId = cloud.active?.id;
    separatingFields.current = true;
    let added = placed;
    try {
      added = await separateDuplicatedFields(
        placed,
        new Set(placed.map((e) => e.id)),
      );
    } catch (error) {
      return notify(
        error instanceof Error && error.message
          ? error.message
          : "回答欄を複製できませんでした。元のワークシートを確認してください。",
      );
    } finally {
      separatingFields.current = false;
    }
    if (latestSlideId.current !== slideId || cloud.active?.id !== deckId)
      return notify("ページが切り替わったため、貼り付けを取り消しました。");
    const current = latestWorkbook.current;
    const page = current.slides.find((s) => s.id === slideId);
    if (!page) return;
    if (page.elements.length + added.length > 200)
      return notify("1ページの要素は200個までです。");
    const nextBook = {
      ...current,
      slides: current.slides.map((s) =>
        s.id === slideId
          ? {
              ...s,
              elements: resolveConnections([...page.elements, ...added]),
            }
          : s,
      ),
    };
    if (!commitWorkbook(nextBook, current))
      return notify("貼り付けできませんでした。");
    setSelectionIds(added.map((e) => e.id));
    setPrimarySelected(added.at(-1)?.id);
    editorNavigationActive.current = false;
  }
  function insertStructure(elements: Element[]) {
    if (cloud.active && elements.some((e) => e.drawing)) {
      const room = cloud.active.id,
        targetId = slide.id;
      void Promise.all(
        elements.map(async (e) => {
          if (!e.drawing) return e;
          const bytes = Uint8Array.from(atob(e.src!.split(",")[1]), (c) =>
            c.charCodeAt(0),
          );
          const blob = new Blob([bytes], { type: "image/png" });
          return {
            ...e,
            src: await cloud.upload(
              new File([blob], "drawing.png", { type: "image/png" }),
              room,
            ),
          };
        }),
      )
        .then((added) => {
          if (cloud.active?.id !== room) return;
          const current = latestWorkbook.current,
            target = current.slides.find((s) => s.id === targetId);
          if (
            !target ||
            !cloud.canEdit(target) ||
            target.elements.length + added.length > 200
          )
            return;
          if (
            commitWorkbook(
              {
                ...current,
                slides: current.slides.map((s) =>
                  s.id === targetId
                    ? { ...s, elements: [...s.elements, ...added] }
                    : s,
                ),
              },
              current,
            )
          ) {
            setSelectionIds(added.map((e) => e.id));
            setPrimarySelected(added[0]?.id);
          }
        })
        .catch((error) => notify((error as Error).message));
      return;
    }
    if (slide.elements.length + elements.length > 200)
      return notify("1ページの要素は200個までです。");
    updateSlide({ elements: [...slide.elements, ...elements] });
    setSelectionIds(elements.map((e) => e.id));
    setPrimarySelected(elements[0]?.id);
  }
  function groupSelection() {
    const ids = expandGroups(slide.elements, selectionIds);
    updateSlide({ elements: groupElements(slide.elements, ids, uid) });
    setSelectionIds(ids);
  }
  function ungroupSelection() {
    updateSlide({ elements: ungroupElements(slide.elements, selectionIds) });
  }
  function followPresentationLink(id: string) {
    if (
      forceAssigned &&
      !latestWorkbook.current.slides.some(
        (s) => s.id === id && canEdit(cloud.access, s, latestWorkbook.current),
      )
    )
      return;
    const target = latestWorkbook.current.slides.find((s) => s.id === id);
    if (!target || !presentation)
      return notify("リンク先のページが見つかりません。");
    setObjectTrail((previous) =>
      [...previous, { slideId: presenting?.slide?.id ?? activeId }].slice(-30),
    );
    setActiveId(id);
    setPendingPresentationLink(undefined);
    setSelected();
  }
  function openObjectLink(id: string) {
    if (
      forceAssigned &&
      !latestWorkbook.current.slides.some(
        (s) => s.id === id && canEdit(cloud.access, s, latestWorkbook.current),
      )
    )
      return notify("現在は自分の担当ページだけ表示できます。");
    const current = latestWorkbook.current,
      target = current.slides.find((s) => s.id === id);
    if (!target) return notify("リンク先のページが見つかりません。");
    if (view === "present") {
      if (!presentation?.ids.includes(id)) {
        setPendingPresentationLink(id);
        return;
      }
      return followPresentationLink(id);
    }
    const sheetId = target.sheetId ?? "main",
      preference = viewFilters[sheetId];
    if (
      preference?.filter &&
      preference.editor !== false &&
      !matchesFilter(
        target,
        resolveMapFilter(
          current,
          sheetId,
          preference.filter,
          cloud.active ? cloud.access : hostAccess(),
        ).filter,
      )
    ) {
      setViewFilters((previous) => ({
        ...previous,
        [sheetId]: { ...previous[sheetId], editor: false },
      }));
      notify(
        "リンク先を表示するため、編集画面のフィルタを一時的に外しました。マップの絞り込みは残っています。",
      );
    }
    editorNavigationActive.current = false;
    setWorkbook({ ...current, activeSheetId: sheetId });
    setActiveId(id);
    setSelected();
  }
  function backFromObjectLink() {
    const current = latestWorkbook.current;
    let i = objectTrail.length - 1;
    while (
      i >= 0 &&
      !current.slides.some((s) => s.id === objectTrail[i].slideId)
    )
      i--;
    const id = i >= 0 ? objectTrail[i].slideId : presenting?.pages[0]?.id;
    setObjectTrail(i >= 0 ? objectTrail.slice(0, i) : []);
    if (id) setActiveId(id);
    else notify("戻るページが見つかりません。");
  }
  useEffect(() => {
    if (
      pendingPresentationLink &&
      !workbook.slides.some((s) => s.id === pendingPresentationLink)
    ) {
      setPendingPresentationLink(undefined);
      notify("リンク先のページが削除されました。");
    }
  }, [pendingPresentationLink, workbook]);
  function notify(message: string) {
    setNoticeLibrary(false);
    setNotice(message);
  }
  useEffect(() => {
    if (protectSaved) {
      setSaveStatus("自動保存を保留中");
      return;
    }
    if (
      saveLocalDeckCopy(
        cloud.active ? `vhslide-cloud-deck:${cloud.active.id}` : KEY,
        JSON.stringify(workbook),
      )
    ) {
      setSaveStatus("この端末に保存済み（自動保存）");
    } else {
      setSaveStatus("端末の保存容量が不足");
      setNotice(
        "この端末への自動保存ができませんでした。端末の保存容量が不足しています。念のため、ファイルメニューからJSONファイルに保存してください。",
      );
    }
  }, [workbook, protectSaved]);
  useEffect(() => {
    if (!notice || protectSaved) return;
    const id = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(id);
  }, [notice, protectSaved]);
  function go(dx: number, dy: number) {
    if (followLocked) return;
    if (!presentation || !presenting) return;
    const next = presentationNeighbor(presenting, presentation.mode, dx, dy);
    if (next) {
      setDirection(dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up");
      setActiveId(next.id);
    }
  }
  function exitPresent(reason?: string) {
    setSpeakerLaunch(undefined);
    const origin = presentation?.returnTo,
      current = latestWorkbook.current;
    setObjectTrail([]);
    setPendingPresentationLink(undefined);
    setPresentation(undefined);
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => {});
    const sheet =
      sheetList(current).find((s) => s.id === origin?.sheetId) ??
      sheetList(current)[0];
    const page =
      current.slides.find(
        (s) => s.id === origin?.activeId && (s.sheetId ?? "main") === sheet.id,
      ) ?? current.slides.find((s) => (s.sheetId ?? "main") === sheet.id);
    setWorkbook({ ...current, activeSheetId: sheet.id });
    if (page) setActiveId(page.id);
    setView(origin?.view ?? "map");
    if (origin?.view === "map" && origin.scroll)
      setMapReturnScroll({ token: Date.now(), ...origin.scroll });
    if (origin && !sheetList(current).some((s) => s.id === origin.sheetId))
      notify(
        `${reason ?? "発表を終了しました。"} 元のシートが削除されたため、${sheet.name}を表示しています。`,
      );
    else if (reason) notify(reason);
  }
  useEffect(() => {
    if (view !== "present" || !presentation || !presenting) return;
    if (cloud.viewingRevoked) {
      exitPresent("作品へのアクセスが終了したため、発表を停止しました。");
      return;
    }
    if (!presenting.pages.length) {
      exitPresent("発表対象のページがすべて削除されました。");
      return;
    }
    const liveIds = new Set(workbook.slides.map((s) => s.id)),
      missing = new Set(presentation.ids.filter((id) => !liveIds.has(id)));
    const removed = [...missing].filter(
      (id) => !presentationMissing.current.has(id),
    );
    presentationMissing.current = missing;
    if (removed.length)
      notify(`発表対象の${removed.length}ページが削除されました。`);
    if (presenting.slide && presenting.slide.id !== activeId) {
      setActiveId(presenting.slide.id);
      if (!liveIds.has(activeId) && objectTrail.length) setObjectTrail([]);
    }
  }, [
    view,
    presentation,
    presenting,
    workbook,
    activeId,
    cloud.viewingRevoked,
  ]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        (cloud.follow.active && !cloud.isHost) ||
        cloud.viewingRevoked ||
        updatesOpen ||
        cloud.panel ||
        toolsOpen ||
        fitRequest ||
        backupOpen ||
        historyPending
      )
        return;
      if (
        (event.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable],[role=menu],[role=dialog],.help-panel",
        )
      )
        return;
      if (view === "present") {
        if (pendingPresentationLink) {
          if (event.key === "Escape") {
            event.preventDefault();
            setPendingPresentationLink(undefined);
          }
          return;
        }
        const steps: Record<string, number[]> = {
          ArrowRight: [1, 0],
          ArrowLeft: [-1, 0],
          ArrowDown: [0, 1],
          ArrowUp: [0, -1],
        };
        if (steps[event.key]) {
          event.preventDefault();
          go(steps[event.key][0], steps[event.key][1]);
        }
        if (event.key === "Escape") exitPresent();
        return;
      }
      const editorSteps: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const target = event.target as HTMLElement;
      if (
        view === "editor" &&
        editorNavigationActive.current &&
        !event.defaultPrevented &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        editorSteps[event.key] &&
        (target === document.body || target.closest(".two-d-rail,.row-flyout"))
      ) {
        event.preventDefault();
        navigateEditor(...editorSteps[event.key]);
        return;
      }
      // With nothing selected, the arrow keys page through slides from
      // anywhere in the editor — no need to click a thumbnail first.
      // (Text entry, menus, dialogs and controls that consume arrows are
      // already excluded above or report defaultPrevented.)
      if (
        view === "editor" &&
        !selected &&
        selectionIds.length === 0 &&
        !event.defaultPrevented &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        editorSteps[event.key]
      ) {
        event.preventDefault();
        navigateEditor(...editorSteps[event.key]);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if (
        view === "editor" &&
        selected &&
        cloud.canEdit(slide) &&
        !event.defaultPrevented &&
        !event.isComposing &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        ["Delete", "Backspace"].includes(event.key)
      ) {
        event.preventDefault();
        deleteSelection();
      }
      if (event.key === "Escape") {
        setSelected(undefined);
        setMoving(undefined);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  useEffect(() => {
    const handler = (event: ClipboardEvent) => {
      if (
        event.defaultPrevented ||
        view !== "editor" ||
        !event.clipboardData ||
        (cloud.follow.active && !cloud.isHost) ||
        cloud.viewingRevoked ||
        updatesOpen ||
        cloud.panel ||
        toolsOpen ||
        fitRequest ||
        backupOpen ||
        historyPending ||
        [
          ...document.querySelectorAll<HTMLElement>(
            '[role="dialog"][aria-modal="true"]',
          ),
        ].some((el) => el.getClientRects().length > 0)
      )
        return;
      const target =
        event.target instanceof globalThis.Element ? event.target : null;
      if (
        target?.closest(
          "input,textarea,select,[role=menu],[role=dialog],.help-panel,.slide-table",
        ) ||
        (target?.closest("[contenteditable]") &&
          !target.closest(".editor-page-current .element")) ||
        window.getSelection()?.toString()
      )
        return;
      const copied = copyObjectSelection();
      if (!copied) return;
      event.clipboardData.setData("text/plain", clipboardText(copied.token));
      event.preventDefault();
      event.stopPropagation();
      notify("コピーしました。別のスライドにも貼り付けできます。");
    };
    window.addEventListener("copy", handler, true);
    return () => window.removeEventListener("copy", handler, true);
  });
  useEffect(() => {
    const handler = (event: ClipboardEvent) => {
      if (
        event.defaultPrevented ||
        view !== "editor" ||
        !event.clipboardData ||
        (cloud.follow.active && !cloud.isHost) ||
        cloud.viewingRevoked ||
        updatesOpen ||
        cloud.panel ||
        toolsOpen ||
        fitRequest ||
        backupOpen ||
        historyPending ||
        [
          ...document.querySelectorAll<HTMLElement>(
            '[role="dialog"][aria-modal="true"]',
          ),
        ].some((el) => el.getClientRects().length > 0)
      )
        return;
      const target =
        event.target instanceof globalThis.Element ? event.target : null;
      if (
        target?.closest(
          "input,textarea,select,[role=menu],[role=dialog],.help-panel,.slide-table",
        ) ||
        (target?.closest("[contenteditable]") &&
          !target.closest(".editor-page-current .element")) ||
        window.getSelection()?.toString()
      )
        return;
      const copied = copyObjectSelection();
      if (!copied) return;
      event.clipboardData.setData("text/plain", clipboardText(copied.token));
      event.preventDefault();
      event.stopPropagation();
      deleteSelection();
      notify("切り取りました。別のスライドにも貼り付けできます。");
    };
    window.addEventListener("cut", handler, true);
    return () => window.removeEventListener("cut", handler, true);
  });
  useEffect(() => {
    const handler = (e: ClipboardEvent) => {
      if (
        (cloud.follow.active && !cloud.isHost) ||
        cloud.viewingRevoked ||
        updatesOpen ||
        cloud.panel ||
        toolsOpen ||
        fitRequest ||
        backupOpen ||
        historyPending
      )
        return;
      const target = e.target instanceof globalThis.Element ? e.target : null;
      if (
        view !== "editor" ||
        target?.closest(
          "input,textarea,select,[role=menu],[role=dialog],.help-panel,.slide-table",
        )
      )
        return;
      const editableText = !!target?.closest("[contenteditable]");
      if (editableText && !target?.closest(".editor-page-current .element"))
        return;
      if (
        e.defaultPrevented ||
        [
          ...document.querySelectorAll<HTMLElement>(
            '[role="dialog"][aria-modal="true"]',
          ),
        ].some((el) => el.getClientRects().length > 0)
      )
        return;
      const copied = clipboardRef.current;
      if (
        copied &&
        e.clipboardData?.getData("text/plain") === clipboardText(copied.token)
      ) {
        e.preventDefault();
        e.stopPropagation();
        pasteObjectSelection();
        return;
      }
      if (editableText) return;
      const file = Array.from(e.clipboardData?.items ?? [])
        .find((i) => i.type.startsWith("image/"))
        ?.getAsFile();
      if (file) {
        e.preventDefault();
        void addImage(file);
      }
    };
    window.addEventListener("paste", handler, true);
    return () => window.removeEventListener("paste", handler, true);
  });
  function addElement(
    type: "text" | "shape" | "line",
    shape: Shape = "rect",
    lineKind: Element["lineKind"] = "straight",
    endArrow: Element["endArrow"] = "none",
    startArrow: Element["startArrow"] = "none",
  ) {
    editorNavigationActive.current = false;
    if (slide.elements.length >= 200)
      return notify("1ページの要素は200個までです。");
    const e: Element =
      type === "line"
        ? {
            id: uid(),
            type,
            x: 280,
            y: 230,
            w: 360,
            h: 80,
            stroke: "#173d38",
            strokeWidth: 3,
            strokeDash: "solid",
            lineKind,
            startArrow,
            endArrow,
            lineStart: { x: 0, y: lineKind === "straight" ? 50 : 80 },
            lineEnd: { x: 100, y: lineKind === "straight" ? 50 : 20 },
          }
        : type === "text"
          ? {
              id: uid(),
              type,
              x: 96,
              y: 180,
              w: 700,
              h: 140,
              text: "ここにことばを入力",
              fontSize: 40,
              bold: false,
              color: "#173d38",
            }
          : {
              id: uid(),
              type,
              shape,
              x: 320,
              y: 160,
              w: 260,
              h: 180,
              fill: "#b8d394",
              stroke: "#173d38",
              text: "",
              fontSize: 24,
              color: "#173d38",
              textAlign: "center",
              verticalAlign: "middle",
            };
    updateSlide({ elements: [...slide.elements, e] });
    setSelected(e.id);
  }
  function addTable(rows: number, columns: number) {
    editorNavigationActive.current = false;
    if (slide.elements.length >= 200)
      return notify("1ページの要素は200個までです。");
    const element: Element = {
      id: uid(),
      type: "table",
      x: 100,
      y: 100,
      w: 760,
      h: 330,
      table: createTable(rows, columns, uid),
      fontSize: 24,
      color: "#173d38",
      fill: "#ffffff",
      stroke: "#79958b",
      textAlign: "left",
    };
    updateSlide({ elements: [...slide.elements, element] });
    setSelected(element.id);
  }
  /** The one path for a chosen image file, shared by image objects and
   * slide background images: format/size checks and decoding. */
  async function decodeImageFile(
    file: File,
    beforeRead?: () => void,
  ): Promise<{ src: string; img: HTMLImageElement }> {
    if (
      !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(
        file.type,
      )
    )
      throw new Error("PNG・JPEG・WebP・GIFの画像を選んでください。");
    if (file.size > 6_000_000) throw new Error("画像は6MBまでです。");
    beforeRead?.();
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const img = new Image();
    img.src = src;
    await img.decode();
    return { src, img };
  }
  /** In a cloud work, register the image as an asset of that work;
   * a local work keeps the data URL. */
  async function storeImageFile(
    file: File,
    dataUrl: string,
    roomId: string | undefined,
  ): Promise<string> {
    if (!roomId) return dataUrl;
    const src = await cloud.upload(file, roomId);
    if (cloud.active?.id !== roomId)
      throw new Error("追加先の作品が切り替わりました。");
    return src;
  }
  async function setSlideBackgroundImage(file: File) {
    const target = latestDeck.current.slides.find((s) => s.id === activeId);
    if (!target) return;
    if (!cloud.canEdit(target)) {
      notify("このスライドは閲覧のみです。");
      return;
    }
    const targetId = target.id;
    const roomId = cloud.active?.id;
    try {
      const decoded = await decodeImageFile(file);
      const src = await storeImageFile(file, decoded.src, roomId);
      // Decoding and uploading are asynchronous: keep edits made meanwhile.
      const current = latestWorkbook.current;
      const page = current.slides.find((s) => s.id === targetId);
      if (!page) throw new Error("設定先のページが削除されました。");
      commitWorkbook(
        {
          ...current,
          slides: current.slides.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  backgroundImage: s.backgroundImage
                    ? { ...s.backgroundImage, src }
                    : defaultBackgroundImage(src),
                }
              : s,
          ),
        },
        current,
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "画像を読み込めませんでした。",
      );
    }
  }
  async function addImage(file: File, replaceId?: string) {
    const target = latestDeck.current.slides.find((s) => s.id === activeId);
    if (target && !cloud.canEdit(target)) {
      notify("このスライドは閲覧のみです。");
      return;
    }
    const targetId = slide.id;
    const originalImage = replaceId
      ? target?.elements.find((e) => e.id === replaceId && e.type === "image")
      : undefined;
    if (replaceId && !originalImage)
      return notify("差し替える画像が見つかりません。");
    const roomId = cloud.active?.id;
    try {
      const { src, img } = await decodeImageFile(file, () => {
        if (!replaceId && slide.elements.length >= 200)
          throw new Error("1ページの要素は200個までです。");
      });
      const ratio = Math.min(
        600 / img.naturalWidth,
        360 / img.naturalHeight,
        1,
      );
      const w = Math.max(20, img.naturalWidth * ratio),
        h = Math.max(20, img.naturalHeight * ratio);
      const e: Element = {
        id: uid(),
        type: "image",
        src,
        x: (W - w) / 2,
        y: (H - h) / 2,
        w,
        h,
      };
      e.src = await storeImageFile(file, src, roomId);
      // File decoding is asynchronous: preserve edits and page navigation made in the meantime.
      const current = latestWorkbook.current;
      const target = current.slides.find((s) => s.id === targetId);
      if (!target) throw new Error("追加先のページが削除されました。");
      if (!replaceId && target.elements.length >= 200)
        throw new Error("1ページの要素は200個までです。");
      const prior = replaceId
        ? target.elements.find((e) => e.id === replaceId)
        : undefined;
      if (replaceId && (!prior || prior.src !== originalImage?.src))
        throw new Error(
          "差し替え中に画像が変更・削除されました。もう一度選んでください。",
        );
      const replacement = prior
        ? {
            ...prior,
            src: e.src,
            crop: coverCrop(
              img.naturalWidth / img.naturalHeight,
              (((prior.rotation ?? 0) % 180) === 90 ? prior.h : prior.w) /
                (((prior.rotation ?? 0) % 180) === 90 ? prior.w : prior.h),
            ),
          }
        : undefined;
      commitWorkbook(
        {
          ...current,
          slides: current.slides.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  elements: replacement
                    ? s.elements.map((item) =>
                        item.id === replaceId ? replacement : item,
                      )
                    : [...s.elements, e],
                }
              : s,
          ),
        },
        current,
      );
      if (latestSlideId.current === targetId) setSelected(replaceId ?? e.id);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "画像を読み込めませんでした。",
      );
    }
  }
  /** Shared tail of every "open a deck built from a file" path:
   * guards against the workbook changing mid-load, then swaps the
   * opened deck in as a local (detached) workbook. */
  async function finishOpenDeck(
    next: Deck,
    epoch: number,
    kindLabel: string,
    extraNote = "",
  ) {
    serializeDeck(next);
    const previous = latestWorkbook.current,
      source = cloud.active?.id,
      doc = cloud.doc;
    if (source) await cloud.prepareBackup();
    else await saveLocalVersion(previous, "ファイルを開く前");
    if (
      epoch !== fileOpenEpoch.current ||
      previous !== latestWorkbook.current ||
      source !== cloud.active?.id ||
      doc !== cloud.doc
    )
      throw new Error(
        "読み込み中に作品が変わりました。もう一度ファイルを開いてください。",
      );
    setViewFilters({});
    setFitRequest(undefined);
    setDeferredFit(undefined);
    setPdfResume(undefined);
    setMapReturnScroll(undefined);
    if (source) {
      cloud.detach();
      setPast([]);
      setFuture([]);
      latestDeck.current = next;
      setWorkbook(next);
    } else if (!commitWorkbook(next, previous, true)) return;
    setProtectSaved(false);
    setActiveId(next.slides[0].id);
    setView("map");
    setMoving(undefined);
    const opened = source
      ? `${kindLabel}を端末の作品として開きました。元のクラウド作品は作品一覧から開けます。`
      : "ファイルを開きました。前の作品へは「もとに戻す」で戻れます。";
    notify(extraNote ? `${opened} ${extraNote}` : opened);
    setNoticeLibrary(!!source);
  }

  async function openLessonDeck(next: Deck) {
    const epoch = ++fileOpenEpoch.current;
    try {
      await finishOpenDeck(
        next,
        epoch,
        "教材スペック",
        "スペックから組み立て直しました。クラウドに保存すると作品として登録されます。",
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "読み込めませんでした。");
    }
  }

  async function openFile(file?: File) {
    if (!file) return;
    const epoch = ++fileOpenEpoch.current;
    try {
      if (file.size > MAX_FILE_BYTES)
        throw new Error(
          `ファイルは${MAX_FILE_BYTES / 1_000_000}MBまでです。`,
        );
      const isPptx = /\.pptx$/i.test(file.name);
      if (isPptx) {
        await finishOpenDeck(
          await importPptx(file),
          epoch,
          "PPTX",
          "PPTXの文字・画像・基本図形を取り込みました。テーマ・グループ・表・グラフ・アニメーションなどは再現されない場合があります。",
        );
        return;
      }
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      const isZip =
        /\.zip$/i.test(file.name) ||
        (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04);
      if (isZip) {
        // A lesson package: verify the manifest, then rebuild from
        // the spec inside. A delivered deck JSON is never trusted.
        const pkg = await readLessonPackage(
          new Uint8Array(await file.arrayBuffer()),
        );
        const result = importSpecValue(
          pkg.spec,
          new Map(
            [...pkg.assets].map(([name, bytes]) => [name, { bytes }]),
          ),
          { missingImageIsError: true },
        );
        if (result.report.frames.length) {
          setLessonImport({
            mode: "review",
            deck: result.deck,
            frames: result.report.frames,
            warnings: result.warnings,
          });
          return;
        }
        await finishOpenDeck(
          result.deck,
          epoch,
          "教材パッケージ",
          "スペックから組み立て直しました。クラウドに保存すると作品として登録されます。",
        );
        return;
      }
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = undefined;
      }
      const record =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : undefined;
      const looksLikeSpec =
        record &&
        (record.format === LESSONSPEC_FORMAT ||
          (record.worksheet !== undefined && Array.isArray(record.slides)));
      if (looksLikeSpec) {
        const result = importSpecText(text);
        if (result.report.frames.length) {
          setLessonImport({
            mode: "review",
            deck: result.deck,
            frames: result.report.frames,
            warnings: result.warnings,
          });
          return;
        }
        await finishOpenDeck(
          result.deck,
          epoch,
          "教材スペック",
          "スペックから組み立て直しました。クラウドに保存すると作品として登録されます。",
        );
        return;
      }
      try {
        await finishOpenDeck(parseDeck(text), epoch, "JSON");
      } catch (error) {
        // A JSON file that is not a deck but looks lesson-shaped
        // (e.g. another AI's plan format) gets the spec error view
        // with a copyable fix request instead of a generic failure.
        const lessonish =
          record &&
          (record.lessons !== undefined ||
            record.worksheet !== undefined ||
            record.format !== undefined);
        if (lessonish) {
          const { errors } = validateSpec(record);
          setLessonImport({
            mode: "errors",
            errors: errors.length
              ? errors
              : [
                  {
                    code: "NOT_LESSONSPEC",
                    path: "",
                    message:
                      "LessonSpecの形になっていません。先頭に format と specVersion の目印が必要です。",
                  },
                ],
          });
          return;
        }
        throw error;
      }
    } catch (error) {
      if (error instanceof LessonSpecError) {
        setLessonImport({ mode: "errors", errors: error.errors });
        return;
      }
      notify(error instanceof Error ? error.message : "読み込めませんでした。");
    }
  }
  async function uploadEmbeddedImages(
    slides: Slide[],
    roomId: string,
  ): Promise<Slide[]> {
    const cache = new Map<string, string>();
    const result: Slide[] = [];
    let count = 0;
    for (const s of slides) {
      const elements: Element[] = [];
      for (const e of s.elements) {
        if (e.type !== "image" || !e.src?.startsWith("data:")) {
          elements.push(e);
          continue;
        }
        const known = cache.get(e.src);
        if (known) {
          elements.push({ ...e, src: known });
          continue;
        }
        const file = dataUrlToFile(e.src, `pptx-image-${++count}`);
        if (!file)
          throw new Error(
            "読み込むファイルの画像を写真として登録できませんでした。",
          );
        const src = await cloud.upload(file, roomId);
        cache.set(e.src, src);
        elements.push({ ...e, src: src });
      }
      let backgroundImage = s.backgroundImage;
      if (backgroundImage?.src.startsWith("data:")) {
        let src = cache.get(backgroundImage.src);
        if (!src) {
          const file = dataUrlToFile(
            backgroundImage.src,
            `pptx-image-${++count}`,
          );
          if (!file)
            throw new Error(
              "読み込むファイルの画像を写真として登録できませんでした。",
            );
          src = await cloud.upload(file, roomId);
          cache.set(backgroundImage.src, src);
        }
        backgroundImage = { ...backgroundImage, src };
      }
      result.push({
        ...s,
        ...(backgroundImage ? { backgroundImage } : {}),
        elements,
      });
    }
    return result;
  }
  /** The one row this member is assigned to, if exactly one row is granted. */
  function myAssignedRow(book: Deck): { sheetId: string; y: number } | null {
    const access = cloud.access;
    if (!access || access.mode !== "scoped" || access.rows.length !== 1)
      return null;
    const grant = access.rows[0];
    const y = axisIndex(book, "rows", grant);
    if (y === undefined) return null;
    return { sheetId: grant.sheetId, y };
  }
  async function openImportAsRow(file?: File) {
    if (!file) return;
    const isPdf = /\.pdf$/i.test(file.name);
    if (!isPdf && !/\.pptx$/i.test(file.name)) {
      notify("PPTXまたはPDFファイルを選んでください。");
      return;
    }
    if (!cloud.isHost && !myAssignedRow(latestWorkbook.current)) {
      notify(
        "読み込みは、ホストか、行を割り当てられた生徒だけが行えます。",
      );
      return;
    }
    try {
      const roomId = cloud.active?.id;
      let slides = isPdf
        ? await importPdf(file)
        : (await importPptx(file)).slides;
      if (roomId) slides = await uploadEmbeddedImages(slides, roomId);
      if (roomId && cloud.active?.id !== roomId)
        throw new Error(
          "読み込み中に作品が切り替わりました。もう一度お試しください。",
        );
      const current = latestWorkbook.current;
      if (cloud.isHost) {
        const sheet = activeSheet(current);
        const next = appendSlidesAsRow(
          current,
          slides,
          sheet.id,
          file.name.replace(/\.(pptx|pdf)$/i, ""),
        );
        if (!commitWorkbook(next, current)) return;
        const first = next.slides[current.slides.length];
        setViewFilters({});
        setActiveId(first.id);
        setSelected(undefined);
        setView("map");
        setMoving(undefined);
        notify(
          isPdf
            ? `PDFの${slides.length}ページを「${sheet.name}」の新しい行として読み込みました。各ページは画像として取り込まれます。`
            : `PPTXの${slides.length}ページを「${sheet.name}」の新しい行として読み込みました。文字・画像・基本図形のみ再現され、テーマ・グループ・表・グラフ・アニメーションなどは再現されない場合があります。`,
        );
        return;
      }
      const target = myAssignedRow(current);
      if (!target) {
        notify(
          "読み込みは、ホストか、行を割り当てられた生徒だけが行えます。",
        );
        return;
      }
      const existing = current.slides.filter(
        (slide) =>
          (slide.sheetId ?? "main") === target.sheetId &&
          slide.y === target.y,
      );
      if (existing.length) {
        setImportChoice({ slides, target, isPdf });
        return;
      }
      finishRowImport(slides, target, "append", isPdf);
    } catch (error) {
      notify(error instanceof Error ? error.message : "読み込めませんでした。");
    }
  }
  function finishRowImport(
    slides: Slide[],
    target: { sheetId: string; y: number },
    mode: "replace" | "append",
    isPdf: boolean,
  ) {
    try {
      const current = latestWorkbook.current;
      const next = placeSlidesInRow(
        current,
        slides,
        target.sheetId,
        target.y,
        mode,
      );
      if (!commitWorkbook(next, current)) return;
      const first = next.slides[next.slides.length - slides.length];
      const sheet = sheetList(next).find((s) => s.id === target.sheetId);
      setViewFilters({});
      if (activeSheet(next).id !== target.sheetId) selectSheet(target.sheetId);
      setActiveId(first.id);
      setSelected(undefined);
      setView("map");
      setMoving(undefined);
      notify(
        `${isPdf ? "PDF" : "PPTX"}の${slides.length}ページを、あなたの行（「${sheet?.name ?? ""}」の${target.y + 1}行目）に読み込みました。${isPdf ? "各ページは画像として取り込まれます。" : ""}`,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "読み込めませんでした。");
    }
  }
  async function appendJsonFile(file?: File) {
    if (!file) return;
    if (!cloud.isHost) return notify("ページの追加はホストだけが行えます。");
    const original = latestWorkbook.current;
    const sheetId = activeSheet(original).id;
    const roomId = cloud.active?.id;
    let staged: Awaited<ReturnType<typeof prepareImportedForms>> | undefined;
    let inserted = false;
    try {
      if (!/\.json$/i.test(file.name))
        throw new Error("JSONファイルを選んでください。");
      if (file.size > MAX_FILE_BYTES)
        throw new Error(
          `ファイルは${MAX_FILE_BYTES / 1_000_000}MBまでです。`,
        );
      let imported = parseDeck(await file.text());
      serializeDeck(appendJsonRows(original, imported, sheetId));
      imported = (await portableDeck(imported)).deck;
      if (roomId) {
        imported = {
          ...imported,
          slides: await uploadEmbeddedImages(imported.slides, roomId),
        };
        staged = await prepareImportedForms(imported, roomId);
        imported = staged.deck;
      }
      if (
        cloud.active?.id !== roomId ||
        latestWorkbook.current !== original ||
        !cloud.isHost ||
        activeSheet(latestWorkbook.current).id !== sheetId
      )
        throw new Error(
          "読み込み中に作品が変更されました。もう一度お試しください。",
        );
      const next = appendJsonRows(original, imported, sheetId);
      if (!commitWorkbook(next, original)) return;
      inserted = true;
      setViewFilters({});
      setActiveId(next.slides[original.slides.length].id);
      setSelected(undefined);
      setView("map");
      setMoving(undefined);
      const failures = (await staged?.activate()) ?? 0;
      setSurveyRefresh((n) => n + 1);
      notify(
        `JSONの${imported.slides.length}ページを現在のシートの下に追加しました。${failures ? ` ${failures}件のフォームは受付を開始できませんでした。フォーム管理で確認してください。` : ""}`,
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "JSONを追加できませんでした。",
      );
    } finally {
      if (staged && !inserted) await staged.cleanup();
    }
  }
  async function download() {
    try {
      const source = forceAssigned
        ? {
            ...workbook,
            routes: [],
            slides: workbook.slides.filter((s) =>
              canEdit(cloud.access, s, workbook),
            ),
          }
        : workbook;
      await saveDeckAsJson(
        source,
        deck.title.replace(/[\\/:*?"<>|]/g, "_") || "VHSlide",
      );
      return true;
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  }
  async function saveDeckAsJson(source: Deck, name: string) {
    const snapshot = cloud.active
      ? snapshotSurveyResults(source, {
          deckId: cloud.active.id,
          enabled: !cloud.viewingRevoked && !cloud.recoveryOnly,
          surveys:
            surveyData.deckId === cloud.active.id &&
            surveyData.userId === cloud.user?.id
              ? surveyData.surveys
              : [],
        })
      : source;
    if (cloud.active) notify("JSONを作成しています…");
    const { deck: portable, missingPhotos } = cloud.active
      ? await portableDeck(snapshot)
      : { deck: snapshot, missingPhotos: 0 };
    const url = URL.createObjectURL(
      new Blob([serializeDeck(portable)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(
      missingPhotos
        ? `JSONファイルを作成しました。ただし、${missingPhotos}枚の写真は読み込めなかったため、元の参照のまま保存しています。ダウンロード先を確認してください。付箋・共有設定・過去の版は含みません。`
        : "JSONファイルを作成しました。ダウンロード先を確認してください。付箋・共有設定・過去の版は含みません。",
    );
  }
  async function downloadRowJson(y: number) {
    try {
      const current = latestDeck.current;
      let rowDeck = extractRowDeck(current, y);
      if (!rowDeck.slides.length)
        return notify("この段にはページがありません。");
      if (forceAssigned) {
        rowDeck = {
          ...rowDeck,
          routes: [],
          slides: rowDeck.slides.filter((s) =>
            canEdit(cloud.access, s, workbook),
          ),
        };
        if (!rowDeck.slides.length)
          return notify("出力できるページがありません。");
      }
      await saveDeckAsJson(
        rowDeck,
        `${current.title.replace(/[\\/:*?"<>|]/g, "_") || "VHSlide"}_${y + 1}段目`,
      );
    } catch (error) {
      notify((error as Error).message);
    }
  }
  function add(at: Slide, dir: "right" | "down") {
    try {
      const next = insert(deck, at, dir);
      if (bounds(next).cols > 100 || bounds(next).rows > 100)
        throw new Error("縦・横は100マスまでです。");
      commit(next);
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function insertEditorLine(
    axis: "row" | "column",
    index: number,
    cross: number,
  ): boolean {
    try {
      const current = latestDeck.current;
      let next = insertGridLine(current, axis, index, cross);
      next = rememberRowPage(next, next.slides.at(-1)!.id);
      if (!commit(next, current)) return false;
      setActiveId(next.slides.at(-1)!.id);
      setSelected(undefined);
      return true;
    } catch (error) {
      notify((error as Error).message);
      return false;
    }
  }
  function assignedPageAt(x: number, y: number, preview = false): boolean {
    try {
      const current = latestWorkbook.current,
        sheet = activeSheet(current).id;
      let next = addGuestPage(
        current,
        cloud.access,
        sheet,
        x,
        y,
        preview ? "__guest_page_preview__" : undefined,
        displayMode,
      );
      if (preview) return true;
      const page = next.slides.at(-1)!;
      next = mergeSheet(next, rememberRowPage(sheetDeck(next), page.id));
      if (!commitWorkbook(next, current)) return false;
      setActiveId(page.id);
      setSelected(undefined);
      return true;
    } catch (error) {
      if (!preview) notify((error as Error).message);
      return false;
    }
  }
  function createEditorPage(x: number, y: number): boolean {
    const current = latestDeck.current;
    if (current.slides.length >= MAX_SLIDES) {
      notify(`ページは${MAX_SLIDES}枚までです。`);
      return false;
    }
    if (current.slides.some((s) => s.x === x && s.y === y)) return false;
    const added = blank(x, y);
    if (
      !commit(
        rememberRowPage(
          { ...current, slides: [...current.slides, added] },
          added.id,
        ),
        current,
      )
    )
      return false;
    setActiveId(added.id);
    setSelected(undefined);
    return true;
  }
  function dropAt(x: number, y: number, source = moving) {
    if (!source) return;
    if (
      source.mode === "slide" &&
      source.x === 0 &&
      source.y === 0 &&
      !deck.slides.some((s) => s.x === x && s.y === y)
    ) {
      notify("はじめのページは、ほかのページと入れかえてください。");
      setMoving(undefined);
      return;
    }
    // Moving an empty row/column into the origin would leave no starting slide.
    const next = swap(deck, source.mode, source, { x, y });
    if (!next.slides.some((s) => s.x === 0 && s.y === 0)) {
      notify("はじめのマスにページが残る場所を選んでください。");
      setMoving(undefined);
      return;
    }
    commit(next);
    setMoving(undefined);
  }
  function launchPresentation(
    ids: string[],
    label: string,
    mode: PresentationSession["mode"],
    startId?: string,
    withNotes = false,
  ) {
    if (!ids.length) {
      notify(
        "対象のページがありません。フィルタの条件を変更するか、解除してください。",
      );
      return;
    }
    setSpeakerLaunch(withNotes ? prepareSpeakerWindow() : undefined);
    const scroll = document.querySelector<HTMLElement>(".map-scroll");
    setPresentation({
      mode,
      ids: [...ids],
      label,
      returnTo: {
        view: view === "editor" ? "editor" : "map",
        sheetId: currentSheetId,
        activeId: view === "editor" ? slide.id : activeId,
        ...(view === "map" && scroll
          ? { scroll: { left: scroll.scrollLeft, top: scroll.scrollTop } }
          : {}),
      },
    });
    setMapReturnScroll(undefined);
    presentationMissing.current = new Set();
    setObjectTrail([]);
    setPendingPresentationLink(undefined);
    setToolsOpen(undefined);
    setFlight(undefined);
    setActiveId(startId && ids.includes(startId) ? startId : ids[0]);
    setDirection("right");
    setView("present");
    try {
      if (!withNotes)
        void document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      /* Windowed presentation remains available. */
    }
  }
  function beginPresentation(
    ids: string[],
    label: string,
    mode: PresentationSession["mode"],
    startId?: string,
    withNotes = false,
  ) {
    setDeferredFit(undefined);
    const pages = latestWorkbook.current.slides.filter((p) =>
      ids.includes(p.id),
    );
    if (needsFitCheck(pages)) {
      setToolsOpen(undefined);
      setFitRequest({ ids, label, mode, startId, withNotes });
    } else launchPresentation(ids, label, mode, startId, withNotes);
  }
  function fixFitIssue(issue: FitIssue) {
    if (!issue.pageId) return;
    openObjectLink(issue.pageId);
    setView("editor");
    setSelected(issue.elementId);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (issue.cellKey)
          document
            .querySelector<HTMLTextAreaElement>(
              `.editor-workspace [data-element-id="${CSS.escape(issue.elementId)}"] textarea[data-cell="${CSS.escape(issue.cellKey)}"]`,
            )
            ?.focus({ preventScroll: true });
      }),
    );
  }
  function startRoute(id: string) {
    const route = workbook.routes?.find((r) => r.id === id),
      pages = route ? routeSlides(workbook, route) : [];
    beginPresentation(
      pages.map((s) => s.id),
      route?.name ?? "保存済みルート",
      "route",
    );
  }
  function startPresent(
    scope: PageScope = actionScope,
    start: "current" | "head" | "row" = "current",
    withNotes = false,
  ) {
    const book = latestWorkbook.current;
    const resolved = resolvePageScope(
      book,
      scope,
      cloud.active ? cloud.access : hostAccess(),
    );
    // The default start is the slide on screen (falling back to the
    // scope's head when it is outside the scope); "head" keeps the
    // old always-from-the-first-page behavior for the whole-sheet
    // entry, and "row" starts at the current row's leftmost slide.
    const startId =
      start === "head"
        ? undefined
        : presentationStartId(book, resolved.ids, slide, start);
    beginPresentation(resolved.ids, resolved.label, "spatial", startId, withNotes);
  }
  // The host's own gather-and-present: start the follow at the
  // page on screen and enter the presentation at that page in one
  // action (the mirror of the guests' request flow, without the
  // request). The fit check is skipped, like the automatic entry
  // when a student starts presenting — the deck is going live in
  // front of the class either way.
  function gatherAndPresent() {
    const target: FollowTarget = {
      mode: "page",
      sheetId: slide.sheetId ?? currentSheetId,
      pageId: slide.id,
    };
    void (async () => {
      try {
        await cloud.startFollow(target);
      } catch (error) {
        notify((error as Error).message);
        return;
      }
      const book = latestWorkbook.current;
      const resolved = resolvePageScope(
        book,
        { kind: "book" },
        cloud.active ? cloud.access : hostAccess(),
      );
      launchPresentation(resolved.ids, resolved.label, "spatial", slide.id);
    })();
  }
  const cloudPresence =
    cloud.active && view !== "present" ? (
      <div className="cloud-presence">
        <Cloud size={14} />
        <SaveState cloud={cloud} />
        <span>
          {cloud.isHost
            ? "ホスト"
            : cloud.access.mode === "none"
              ? studentText(displayMode, "presence.viewOnly")
              : cloud.access.mode === "scoped"
                ? assignmentReadiness(workbook, cloud.access).kind === "waiting"
                  ? studentText(displayMode, "presence.waiting")
                  : studentText(displayMode, "presence.scoped")
                : studentText(displayMode, "presence.all")}
        </span>
        <span>
          {studentText(displayMode, "presence.members", {
            n: cloud.members.length,
          })}
        </span>
        <span className="cloud-participants">
          {cloud.members.map((member) => member.name).join("、")}
        </span>
        {cloud.error && !cloud.needsAttention && !cloud.canRetryConnection && (
          <span role="alert">{cloud.error}</span>
        )}
      </div>
    ) : null;
  function rebindMergedSheet(info: WorksheetMergeInfo) {
    if (cloud.active?.id !== info.deckId || !cloud.isHost) return;
    const current = latestWorkbook.current;
    const next = rebindMergedWorksheet(current, info);
    if (next !== current) commitWorkbook(next, current, true);
  }
  function syncSavedForm(draft: FormDraft) {
    if (cloud.active?.id !== draft.deckId || !cloud.isHost) return false;
    const current = latestWorkbook.current;
    const next = syncFormDefinitions(current, draft);
    return next === current || commitWorkbook(next, current, true);
  }
  function separateWorksheetOnSlide(
    elementId: string,
    definition: WorksheetDefinition,
  ) {
    const current = latestWorkbook.current;
    const page = current.slides.find((item) => item.id === slide.id);
    const index =
      page?.elements.findIndex((item) => item.id === elementId) ?? -1;
    const element = page?.elements[index];
    if (
      latestSlideId.current !== slide.id ||
      !page ||
      !element?.worksheet ||
      !cloud.canEdit(page) ||
      element.worksheet.deckId !== cloud.active?.id
    )
      throw Error("編集できる共有ワークシートを開いてください。");
    const parts = separateWorksheet(element, definition, uid);
    if (page.elements.length - 1 + parts.length > 200)
      throw Error(
        "1ページの要素は200個までです。空きのあるページでお試しください。",
      );
    const elements = page.elements.map((item) =>
      item.type === "line"
        ? {
            ...item,
            ...(item.startAnchor?.elementId === elementId
              ? { startAnchor: { ...item.startAnchor, elementId: parts[0].id } }
              : {}),
            ...(item.endAnchor?.elementId === elementId
              ? { endAnchor: { ...item.endAnchor, elementId: parts[0].id } }
              : {}),
          }
        : item,
    );
    elements.splice(index, 1, ...parts);
    const next = {
      ...current,
      slides: current.slides.map((item) =>
        item.id === page.id
          ? { ...item, elements: resolveConnections(elements) }
          : item,
      ),
    };
    if (!commitWorkbook(next, current))
      throw Error("入力欄を個別に配置できませんでした。");
    const first = parts.find((item) => item.responseField);
    setSelected(first?.id);
    notify(
      "入力欄を個別に配置しました。枠をドラッグして移動・サイズ変更できます。",
    );
  }
  const followPage = view === "present" ? presenting?.slide : slide;
  // While the teacher shows a group's webbing map from the console,
  // that target overrides the view-derived one until they stop.
  const [groupShow, setGroupShow] = useState<FollowTarget | undefined>();
  const groupShowStartedFollow = useRef(false);
  // While the teacher shows one student's (or group's) thinking
  // chart from the console, that target overrides too. The two
  // overrides are exclusive: taking one over hands the follow to it.
  const [chartShow, setChartShow] = useState<ChartShowRequest | undefined>();
  const chartShowStartedFollow = useRef(false);
  const chartTarget: FollowTarget | undefined = chartShow
    ? { mode: "thinking", sheetId: chartShow.sheetId, pageId: chartShow.pageId }
    : undefined;
  const chartShare = chartShow
    ? {
        toolId: chartShow.toolId,
        owner: chartShow.owner,
        showNames: chartShow.showNames,
      }
    : undefined;
  // The same override for one student's free-edit slide (stage 2b):
  // exclusive with the group and chart overrides.
  const [editShow, setEditShow] = useState<EditSlideShowRequest | undefined>();
  const editShowStartedFollow = useRef(false);
  const editTarget: FollowTarget | undefined = editShow
    ? { mode: "editslide", sheetId: editShow.sheetId, pageId: editShow.pageId }
    : undefined;
  const editShare = editShow
    ? {
        toolId: "",
        owner: editShow.owner,
        showNames: editShow.showNames,
        defId: editShow.defId,
      }
    : undefined;
  const handleGroupShow = (target?: FollowTarget) => {
    if (!target) {
      setGroupShow(undefined);
      if (groupShowStartedFollow.current) {
        groupShowStartedFollow.current = false;
        if (cloud.follow.active)
          void cloud
            .stopFollow()
            .catch((error) => notify((error as Error).message));
      }
      return;
    }
    if (chartShow) {
      groupShowStartedFollow.current = chartShowStartedFollow.current;
      chartShowStartedFollow.current = false;
      setChartShow(undefined);
    }
    if (editShow) {
      groupShowStartedFollow.current = editShowStartedFollow.current;
      editShowStartedFollow.current = false;
      setEditShow(undefined);
    }
    const wasActive = cloud.follow.active;
    setGroupShow(target);
    if (!wasActive) {
      groupShowStartedFollow.current = true;
      void cloud.startFollow(target).catch((error) => {
        groupShowStartedFollow.current = false;
        setGroupShow(undefined);
        notify((error as Error).message);
      });
    } else if (cloud.follow.pinned) {
      void cloud
        .resumeFollow(target)
        .catch((error) => notify((error as Error).message));
    }
    // Active and unpinned: the move effect below carries the target.
  };
  const handleChartShow = (req?: ChartShowRequest) => {
    if (!req) {
      setChartShow(undefined);
      if (chartShowStartedFollow.current) {
        chartShowStartedFollow.current = false;
        if (cloud.follow.active)
          void cloud
            .stopFollow()
            .catch((error) => notify((error as Error).message));
      }
      return;
    }
    if (groupShow) {
      chartShowStartedFollow.current = groupShowStartedFollow.current;
      groupShowStartedFollow.current = false;
      setGroupShow(undefined);
    }
    if (editShow) {
      chartShowStartedFollow.current = editShowStartedFollow.current;
      editShowStartedFollow.current = false;
      setEditShow(undefined);
    }
    const target: FollowTarget = {
      mode: "thinking",
      sheetId: req.sheetId,
      pageId: req.pageId,
    };
    const share = {
      toolId: req.toolId,
      owner: req.owner,
      showNames: req.showNames,
    };
    const wasActive = cloud.follow.active;
    setChartShow(req);
    if (!wasActive) {
      chartShowStartedFollow.current = true;
      void cloud.startFollow(target, share).catch((error) => {
        chartShowStartedFollow.current = false;
        setChartShow(undefined);
        notify((error as Error).message);
      });
    } else if (cloud.follow.pinned) {
      void cloud
        .resumeFollow(target, share)
        .catch((error) => notify((error as Error).message));
    }
    // Active and unpinned: the move effect below carries the target.
  };
  const handleEditShow = (req?: EditSlideShowRequest) => {
    if (!req) {
      setEditShow(undefined);
      if (editShowStartedFollow.current) {
        editShowStartedFollow.current = false;
        if (cloud.follow.active)
          void cloud
            .stopFollow()
            .catch((error) => notify((error as Error).message));
      }
      return;
    }
    if (groupShow) {
      editShowStartedFollow.current = groupShowStartedFollow.current;
      groupShowStartedFollow.current = false;
      setGroupShow(undefined);
    }
    if (chartShow) {
      editShowStartedFollow.current = chartShowStartedFollow.current;
      chartShowStartedFollow.current = false;
      setChartShow(undefined);
    }
    const target: FollowTarget = {
      mode: "editslide",
      sheetId: req.sheetId,
      pageId: req.pageId,
    };
    const share = {
      toolId: "",
      owner: req.owner,
      showNames: req.showNames,
      defId: req.defId,
    };
    const wasActive = cloud.follow.active;
    setEditShow(req);
    if (!wasActive) {
      editShowStartedFollow.current = true;
      void cloud.startFollow(target, share).catch((error) => {
        editShowStartedFollow.current = false;
        setEditShow(undefined);
        notify((error as Error).message);
      });
    } else if (cloud.follow.pinned) {
      void cloud
        .resumeFollow(target, share)
        .catch((error) => notify((error as Error).message));
    }
    // Active and unpinned: the move effect below carries the target.
  };
  const followWasActive = useRef(false);
  useEffect(() => {
    // Clear the show overrides when follow ends by any other route —
    // but not while a start from the console is still in flight.
    if (followWasActive.current && !cloud.follow.active && groupShow) {
      setGroupShow(undefined);
      groupShowStartedFollow.current = false;
    }
    if (followWasActive.current && !cloud.follow.active && chartShow) {
      setChartShow(undefined);
      chartShowStartedFollow.current = false;
    }
    if (followWasActive.current && !cloud.follow.active && editShow) {
      setEditShow(undefined);
      editShowStartedFollow.current = false;
    }
    followWasActive.current = cloud.follow.active;
  }, [cloud.follow.active, groupShow, chartShow, editShow]);
  // When follow ends, a guest stays on the page they were shown instead of
  // returning to the page they had open before follow started — also when
  // they were in the middle of editing. Their in-progress input is saved
  // in the background at the moment follow starts (backgroundSave), so
  // there is nothing to return to.
  const guestFollowTarget = useRef<FollowTarget | undefined>(undefined);
  const followWasActiveForSave = useRef(false);
  useEffect(() => {
    if (cloud.follow.active) {
      if (!followWasActiveForSave.current && cloud.active && !cloud.isHost)
        requestBackgroundSave();
      followWasActiveForSave.current = true;
      guestFollowTarget.current = cloud.follow.target;
      return;
    }
    followWasActiveForSave.current = false;
    const target = guestFollowTarget.current;
    guestFollowTarget.current = undefined;
    if (!target || !cloud.active || cloud.isHost) return;
    const book = latestWorkbook.current,
      sheetSlides = book.slides.filter(
        (s) => (s.sheetId ?? "main") === target.sheetId,
      );
    if (!sheetSlides.length) return;
    let page =
      sheetSlides.find((s) => s.id === target.pageId) ?? sheetSlides[0];
    if (page && isSlideHidden(book, page)) {
      const replacement = nearestVisibleSlide(book, page);
      if (!replacement) return;
      page = replacement;
    }
    if (activeSheet(book).id !== target.sheetId)
      setWorkbook({ ...book, activeSheetId: target.sheetId });
    setActiveId(page.id);
  }, [cloud.follow, cloud.active, cloud.isHost]);
  // While a presenter drives the follow, the host's own screen tracks
  // the page the presenter shows: the host machine is usually the one
  // feeding the room monitor, so it has to show what the presenter
  // advances to. This is local navigation only — it sends no move, so
  // it never counts as the host taking control back (that happens when
  // the host actually navigates, which sends a move command).
  const hostPresenterSyncKey = useRef("");
  useEffect(() => {
    const follow = cloud.follow;
    if (!follow.active || !cloud.isHost || !follow.presenter) {
      hostPresenterSyncKey.current = "";
      return;
    }
    const target = follow.target;
    if (!target || target.mode !== "page" || !target.pageId) return;
    const key = `${target.sheetId ?? "main"}:${target.pageId}`;
    if (hostPresenterSyncKey.current === key) return;
    hostPresenterSyncKey.current = key;
    const book = latestWorkbook.current,
      sheetSlides = book.slides.filter(
        (s) => (s.sheetId ?? "main") === (target.sheetId ?? "main"),
      );
    if (!sheetSlides.length) return;
    let page =
      sheetSlides.find((s) => s.id === target.pageId) ?? sheetSlides[0];
    if (page && isSlideHidden(book, page)) {
      const replacement = nearestVisibleSlide(book, page);
      if (!replacement) return;
      page = replacement;
    }
    if (activeSheet(book).id !== (target.sheetId ?? "main"))
      setWorkbook({ ...book, activeSheetId: target.sheetId ?? "main" });
    setActiveId(page.id);
    // From the map, step into the page so the host's own screen (the
    // monitor feed) shows what the presenter picked, like the class.
    // (In the presentation view the shown slide follows activeId, so
    // no view change is needed there.)
    if (view === "map") setView("editor");
  }, [cloud.follow, cloud.isHost, view]);
  // When a student starts presenting, the host machine is the room
  // display: it enters the full-screen presentation at the followed
  // page, with the whole book in scope so any page the presenter
  // picks can be shown. The pre-flight fit check is skipped on
  // purpose — the deck is already live in front of the class.
  const presenterOnScreen = !!(
    cloud.follow.active && cloud.follow.presenter
  );
  const wasPresenterOnScreen = useRef(false);
  useEffect(() => {
    const was = wasPresenterOnScreen.current;
    wasPresenterOnScreen.current = presenterOnScreen;
    if (!presenterOnScreen || was || !cloud.isHost) return;
    const target = cloud.follow.active ? cloud.follow.target : undefined;
    const startId = target?.mode === "page" ? target.pageId : undefined;
    if (
      view === "present" &&
      presentation &&
      (!startId || presentation.ids.includes(startId))
    )
      return; // already presenting a scope that covers the page
    const book = latestWorkbook.current;
    const resolved = resolvePageScope(
      book,
      { kind: "book" },
      cloud.active ? cloud.access : hostAccess(),
    );
    launchPresentation(resolved.ids, resolved.label, "spatial", startId);
  }, [
    presenterOnScreen,
    cloud.isHost,
    view,
    presentation,
    cloud.follow,
    cloud.access,
    cloud.active,
  ]);
  const viewFollowTarget: FollowTarget =
    view === "map"
      ? {
          mode: "map",
          sheetId: currentSheetId,
          ...(followPage && (followPage.sheetId ?? "main") === currentSheetId
            ? { pageId: followPage.id }
            : {}),
        }
      : {
          mode: "page",
          sheetId: followPage?.sheetId ?? currentSheetId,
          pageId: followPage?.id,
        };
  const [presentNominee, setPresentNominee] = useState("");
  const followTarget: FollowTarget =
    editTarget ?? chartTarget ?? groupShow ?? viewFollowTarget;
  const followShare =
    followTarget.mode === "thinking"
      ? chartShare
      : followTarget.mode === "editslide"
        ? editShare
        : undefined;
  const followTargetKey = JSON.stringify({
      target: followTarget,
      share: followShare ?? null,
    }),
    lastFollowTarget = useRef("");
  useEffect(() => {
    if (!cloud.drivesFollow || !cloud.follow.active || cloud.follow.pinned) {
      lastFollowTarget.current = "";
      return;
    }
    if (
      followTarget.mode !== "thinking" &&
      followTarget.mode !== "editslide" &&
      JSON.stringify(cloud.follow.target) === JSON.stringify(followTarget)
    ) {
      lastFollowTarget.current = followTargetKey;
      return;
    }
    // While a student is presenting, the host's own screen only
    // mirrors the presenter's page: entering the presentation view
    // (or stepping in from the map) restates that same page in page
    // mode, which must not be read as the host moving — a move here
    // would end the delegation on the spot. A move to a *different*
    // page still takes control back, as before.
    if (
      cloud.follow.presenter &&
      followTarget.pageId &&
      (cloud.follow.target.mode === "page" ||
        cloud.follow.target.mode === "map") &&
      cloud.follow.target.pageId === followTarget.pageId &&
      (cloud.follow.target.sheetId ?? "main") ===
        (followTarget.sheetId ?? "main")
    ) {
      lastFollowTarget.current = followTargetKey;
      return;
    }
    if (lastFollowTarget.current === followTargetKey) return;
    lastFollowTarget.current = followTargetKey;
    void cloud
      .moveFollow(followTarget, followShare)
      .catch((error) => notify(error.message));
  }, [
    followTargetKey,
    cloud.follow.active,
    cloud.follow.active && cloud.follow.pinned,
    cloud.drivesFollow,
  ]);
  // While a student is presenting, the host machine is in the
  // presentation view as the room display — but the follow state
  // must not say "presenting", or every student's screen would
  // strip down to the bare slide and the presenter would lose
  // their navigation and notes.
  const followPresenting =
    view === "present" &&
    !(cloud.follow.active && cloud.follow.presenter);
  useEffect(() => {
    cloud.followPresenting = followPresenting;
    if (cloud.drivesFollow && cloud.follow.active)
      void cloud.syncFollowPresentation().catch(() => {});
  }, [followPresenting, cloud.follow.active, cloud.drivesFollow]);
  const iconSize = 17;
  const followButtons = (
    <div className="host-follow-buttons">
            <button
              className={`button ${cloud.follow.active ? "follow-running" : "outline"}`}
              aria-label="全員の画面を同期"
              aria-pressed={cloud.follow.active}
              disabled={
                !cloud.followConnected ||
                cloud.followPending ||
                (!cloud.follow.active &&
                  followTarget.mode === "page" &&
                  !workbook.slides.some((s) => s.id === followTarget.pageId))
              }
              onClick={() =>
                void (
                  cloud.follow.active
                    ? cloud.stopFollow()
                    : cloud.startFollow(followTarget, followShare)
                ).catch((error) => notify(error.message))
              }
            >
              {cloud.follow.active ? "集合を終了" : "全員を集合"}
            </button>
            {cloud.follow.active &&
              cloud.drivesFollow &&
              (cloud.follow.pinned || cloud.follow.target.mode === "page") && (
                <button
                  className="button outline"
                  disabled={!cloud.followConnected || cloud.followPending}
                  onClick={() =>
                    void (
                      cloud.follow.active && cloud.follow.pinned
                        ? cloud.resumeFollow(followTarget)
                        : cloud.pinFollow()
                    ).catch((error) => notify(error.message))
                  }
                >
                  {cloud.follow.pinned
                    ? "画面の同期を再開"
                    : "ゲストの画面を固定"}
                </button>
              )}
    </div>
  );
  const followStatus = cloud.follow.active ? (
            <span role="status">
              {cloud.follow.pinned
                ? "ゲスト画面を固定中・"
                : "全員に表示中・ゲスト"}
              {cloud.members.filter((m) => m.id !== cloud.user?.id).length}人
            </span>
  ) : null;
  const followPresenter =
    cloud.follow.active && cloud.drivesFollow ? (
            <div className="host-follow-presenter-controls">
              {cloud.follow.presenter ? (
                <>
                  <span role="status">
                    {cloud.follow.presenter.name}さんが発表中
                  </span>
                  <button
                    className="button outline"
                    disabled={!cloud.followConnected || cloud.followPending}
                    onClick={() =>
                      void cloud
                        .presentRevoke()
                        .catch((error) => notify(error.message))
                    }
                  >
                    操作を取り戻す
                  </button>
                </>
              ) : (
                <>
                  <span className="host-follow-presenter-label">発表者：</span>
                  <select
                    aria-label="発表者を指名"
                    value={presentNominee}
                    onChange={(event) => setPresentNominee(event.target.value)}
                  >
                    <option value="">発表者を指名…</option>
                    {cloud.members
                      .filter((m) => m.id !== cloud.user?.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                  <button
                    className="button outline"
                    disabled={
                      !presentNominee ||
                      !cloud.followConnected ||
                      cloud.followPending
                    }
                    onClick={() => {
                      const member = cloud.members.find(
                        (m) => m.id === presentNominee,
                      );
                      if (member)
                        void cloud
                          .presentNominate(member.id, member.name)
                          .catch((error) => notify(error.message));
                    }}
                  >
                    指名する
                  </button>
                </>
              )}
              {(cloud.follow.presentRequests ?? []).map((request) => (
                <span key={request.id} className="host-follow-request">
                  {request.name}さんが発表を希望しています
                  <button
                    className="button primary"
                    disabled={!cloud.followConnected || cloud.followPending}
                    onClick={() =>
                      void cloud
                        .presentApprove(request.id)
                        .catch((error) => notify(error.message))
                    }
                  >
                    承認して発表してもらう
                  </button>
                  <button
                    className="button outline"
                    disabled={!cloud.followConnected || cloud.followPending}
                    onClick={() =>
                      void cloud
                        .presentDeny(request.id)
                        .catch((error) => notify(error.message))
                    }
                  >
                    却下
                  </button>
                </span>
              ))}
            </div>
    ) : null;
  const followControls = (
    <>
      {cloud.active && cloud.isHost && (
        <div className="host-follow-controls">
          {followButtons}
          {followStatus}
          {followPresenter}
        </div>
      )}
      {cloud.active && cloud.isHost && view !== "present" && (
        <button
          className="button outline"
          aria-pressed={view === "console"}
          onClick={() => setView(view === "console" ? "map" : "console")}
        >
          {view === "console" ? "コンソールを閉じる" : "授業コンソール"}
        </button>
      )}
      {cloud.active &&
        !cloud.isHost &&
        view !== "present" &&
        view !== "console" && (
          <button
            className="button outline"
            aria-pressed={view === "record"}
            onClick={() => setView(view === "record" ? "map" : "record")}
          >
            {view === "record" ? "記録を閉じる" : "学びの記録"}
          </button>
        )}
    </>
  );
  // The workspace header is a fixed 48px strip: only the follow
  // toggle buttons fit there. The status and the presenter controls
  // get their own full-width bar under the header while follow runs,
  // so nothing is clipped (0.191.0's header-growth fix did not apply
  // to the workspace-mode header).
  const followHeaderControls = (
    <>
      {cloud.active && cloud.isHost && (
        <div className="host-follow-controls">{followButtons}</div>
      )}
      {cloud.active && cloud.isHost && view !== "present" && (
        <button
          className="button outline"
          aria-pressed={view === "console"}
          onClick={() => setView(view === "console" ? "map" : "console")}
        >
          {view === "console" ? "コンソールを閉じる" : "授業コンソール"}
        </button>
      )}
      {cloud.active &&
        !cloud.isHost &&
        view !== "present" &&
        view !== "console" && (
          <button
            className="button outline"
            aria-pressed={view === "record"}
            onClick={() => setView(view === "record" ? "map" : "record")}
          >
            {view === "record" ? "記録を閉じる" : "学びの記録"}
          </button>
        )}
    </>
  );
  const followHostBar =
    cloud.active && cloud.isHost && cloud.follow.active ? (
      <div className="host-follow-hostbar">
        {followStatus}
        {followPresenter}
      </div>
    ) : null;
  // Gather-and-present, while no follow is running: the host sees
  // each waiting request with its decision buttons; the requesting
  // student sees that they are waiting, with a way to withdraw.
  const gatherRequests = !cloud.follow.active
    ? (cloud.follow.gatherRequests ?? [])
    : [];
  const myGatherRequest = gatherRequests.find((r) => r.id === cloud.user?.id);
  const gatherRequestRow = (r: (typeof gatherRequests)[number]) => (
    <div className="gather-request-row" key={r.id}>
      <span>{r.name}さんが集合をかけて発表を求めています</span>
      <button
        className="button primary"
        onClick={() => {
          // Show the requested page on this machine first:
          // the follow is about to start there, and this
          // screen's own derived target must already match
          // it — otherwise the driver would read the
          // difference as the host moving and end the
          // delegation on the spot.
          if (r.target.sheetId !== currentSheetId)
            selectSheet(r.target.sheetId);
          if (r.target.pageId) setActiveId(r.target.pageId);
          void cloud
            .gatherApprove(r.id)
            .catch((error: Error) => notify(error.message));
        }}
      >
        承認して集合・発表を開始
      </button>
      <button
        className="button outline"
        onClick={() =>
          void cloud
            .gatherDeny(r.id)
            .catch((error: Error) => notify(error.message))
        }
      >
        却下
      </button>
    </div>
  );
  const gatherBar =
    cloud.active &&
    !cloud.follow.active &&
    (cloud.isHost ? gatherRequests.length > 0 : !!myGatherRequest) ? (
      <div className="gather-request-bar">
        {cloud.isHost
          ? gatherRequests.map(gatherRequestRow)
          : myGatherRequest && (
              <div className="gather-request-row">
                <span>
                  先生に「集合をかけて発表」の許可を求めています。このページで待っていてください。
                </span>
                <button
                  className="button outline"
                  onClick={() =>
                    void cloud
                      .cancelGatherRequest()
                      .catch((error: Error) => notify(error.message))
                  }
                >
                  取り消す
                </button>
              </div>
            )}
      </div>
    ) : null;
  const undoRedoButtons = (
    <>
      <button
        className="icon-button"
        aria-label="もとに戻す"
        title={
          cloud.undoManager
            ? "自分の変更をもとに戻す (Ctrl+Z)"
            : "もとに戻す (Ctrl+Z)"
        }
        disabled={
          cloud.undoManager ? !cloud.undoManager.canUndo() : !past.length
        }
        onClick={undo}
      >
        <Undo2 size={18} />
      </button>
      <button
        className="icon-button"
        aria-label="やり直す"
        title={
          cloud.undoManager
            ? "自分の変更をやり直す (Ctrl+Shift+Z)"
            : "やり直す (Ctrl+Shift+Z)"
        }
        disabled={
          cloud.undoManager ? !cloud.undoManager.canRedo() : !future.length
        }
        onClick={redo}
      >
        <Redo2 size={18} />
      </button>
    </>
  );
  const helpMenu = (
    <>
      <span className="small-divider" />
      <ActionMenu
        label="ヘルプ"
        showLabel
        portal
        items={[
          { label: "更新履歴", action: openUpdates },
          { label: "使い方", action: toggleHelp },
          { label: "ファイルサイズ", action: () => setDeckSizeOpen(true) },
          ...(operatePage
            ? [
                {
                  label: "運用ページ",
                  action: () => {
                    location.assign("/operate.html");
                  },
                },
              ]
            : []),
        ]}
      />
    </>
  );
  const historyActions = (
    <div className="history">
      {undoRedoButtons}
      {helpMenu}
    </div>
  );
  // Editor toolbar layout (UI review M2): undo/redo sit at the left end,
  // right after the back-to-map button, while the help menu stays at the
  // right end. The map toolbar keeps the combined block above.
  const editorUndoRedo = (
    <div className="history undo-actions">{undoRedoButtons}</div>
  );
  const editorHelp = <div className="history help-actions">{helpMenu}</div>;
  if (cloud.viewingRevoked)
    return (
      <CloudDocument.Provider value={cloud.doc}>
        <main className="access-revoked" role="alert">
          <h1>作品へのアクセスを確認してください</h1>
          <p>
            参加権限またはログイン状態が変わったため、作品の表示を停止しました。
          </p>
          <button className="button primary" onClick={() => location.reload()}>
            ログイン状態を確認して開き直す
          </button>
          <button
            className="button outline"
            onClick={() => {
              cloud.panel = true;
              cloud.onState();
              void cloud.refresh().catch((error) => {
                cloud.error = error.message;
                cloud.onState();
              });
            }}
          >
            作品一覧を開く
          </button>
        </main>
        {cloud.panel && (
          <Suspense fallback={<p role="status">作品一覧を読み込み中…</p>}>
            <CloudPanel
              cloud={cloud}
              deck={workbook}
              onLocal={returnToLocal}
              initialTab="library"
            />
          </Suspense>
        )}
      </CloudDocument.Provider>
    );
  const formFollowTarget =
    followLocked && cloud.follow.active ? cloud.follow.target : undefined;
  const displayedFormSlide = formFollowTarget
    ? formFollowTarget.mode === "map"
      ? undefined
      : workbook.slides.find((page) => page.id === formFollowTarget.pageId)
    : view === "map"
      ? undefined
      : slide;
  const worksheetProps = {
    deckId: cloud.active?.id,
    handleRef: worksheetHandle,
    userId: cloud.user?.id,
    host: cloud.isHost,
    blocked: cloud.viewingRevoked || cloud.recoveryOnly,
    pollActive: !!displayedFormSlide?.elements.some(
      (e) =>
        e.worksheet ||
        e.worksheetResult ||
        !!e.embed?.outputs?.length ||
        e.responseField?.source === "worksheet",
    ),
    presenting: view === "present" || (!cloud.isHost && cloud.follow.active),
    onEmbed: (worksheet: import("./worksheets").WorksheetView) => {
      if (!cloud.active || !cloud.isHost || worksheet.status === "draft")
        throw new Error("ホストが受付を開始してから配置してください。");
      const current = latestWorkbook.current;
      const target = current.slides.find((s) => s.id === latestSlideId.current);
      if (!target || target.elements.length >= 200)
        throw new Error("配置先のページを確認してください。");
      const element: Element = {
        id: uid(),
        type: "shape",
        shape: "rounded",
        x: 20,
        y: 15,
        w: 920,
        h: 510,
        fill: "#ffffff",
        stroke: "#dc8945",
        text: `ワークシート：${worksheet.title}`,
        worksheet: parseWorksheetBinding({
          ...worksheet,
          deckId: cloud.active.id,
          worksheetId: worksheet.id,
        }),
      };
      const next = {
        ...current,
        slides: current.slides.map((s) =>
          s.id === target.id ? { ...s, elements: [...s.elements, element] } : s,
        ),
      };
      if (!commitWorkbook(parseDeck(serializeDeck(next)), current, true))
        throw new Error("配置できませんでした。");
      if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => {});
      setSpeakerLaunch(undefined);
      setPresentation(undefined);
      setObjectTrail([]);
      setPendingPresentationLink(undefined);
      setSelected(element.id);
      setView("editor");
      notify(
        "ワークシートを配置しました。各自のアカウントで入力・保存できます。",
      );
    },
  };
  const content = createElement(
    SurveySlideContext.Provider,
    {
      value: {
        deckId: cloud.active?.id,
        userId: cloud.user?.id,
        enabled: !!cloud.active && !cloud.viewingRevoked && !cloud.recoveryOnly,
        surveys:
          surveyData.deckId === cloud.active?.id &&
          surveyData.userId === cloud.user?.id
            ? surveyData.surveys
            : [],
        onUpdated: (surveys, deckId, userId) => {
          if (deckId !== cloud.active?.id || userId !== cloud.user?.id) return;
          setSurveyData({
            deckId: cloud.active?.id,
            userId: cloud.user?.id,
            surveys,
          });
          setSurveyRefresh((n) => n + 1);
        },
      },
    },
    <CloudDocument.Provider value={cloud.doc}>
      <div
        aria-hidden={followLocked ? true : undefined}
        inert={updatesOpen || cloud.panel || historyPending}
        onPointerDownCapture={(event) => {
          if (flight && event.pointerType !== "touch")
            flushSync(() => setFlight(undefined));
        }}
        onKeyDownCapture={() => {
          if (flight) flushSync(() => setFlight(undefined));
        }}
        className={`app-shell ${view !== "present" ? "workspace-mode" : ""} ${view === "editor" ? "editing" : view === "map" ? "mapping" : view === "console" ? "consoling" : ""} ${flight ? `workspace-transition-${flight.destination}` : ""}`}
      >
        <input
          ref={jsonRef}
          type="file"
          accept=".json,.pptx,.zip,application/json,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip"
          hidden
          onChange={(e) => {
            void openFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={pptxRowRef}
          type="file"
          accept=".pptx,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf"
          hidden
          onChange={(e) => {
            void openImportAsRow(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={jsonAppendRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            void appendJsonFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={imageRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) void addImage(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {view !== "present" && (
          <>
            <header className="app-header">
              <a
                className="brand"
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  setView("map");
                }}
                aria-label="VHSlide 全体マップ"
              >
                <span className="brand-icon">
                  <LayoutGrid size={22} />
                </span>
                VH<span>Slide</span>
                <span className="beta">BETA</span>
              </a>
              <span className="header-divider" />
              <div className="header-document">
                <input
                  className="deck-title"
                  aria-label="作品のタイトル"
                  readOnly={!cloud.isHost}
                  maxLength={200}
                  value={deck.title}
                  onChange={(e) => commit({ ...deck, title: e.target.value })}
                />
                {cloudPresence}
                {!cloud.active && (
                  <SaveState cloud={cloud} local={saveStatus} />
                )}
                {forceAssigned && (
                  <span className="assigned-status" role="status">
                    ホストの設定：自分の担当のみ表示
                  </span>
                )}
              </div>
              <div className="header-actions">
                <div
                  className="header-scroll"
                  data-role={cloud.active && !cloud.isHost ? "guest" : "host"}
                >
                  <div className="file-actions">
                    <ActionMenu
                      label="ファイル"
                      showLabel
                      portal
                      icon={<FolderOpen size={17} aria-hidden="true" />}
                      items={[
                        {
                          label: "新しく",
                          action: () => {
                            if (cloud.active && !returnToLocal()) return;
                            const next: Deck = {
                              version: 1,
                              title: "あたらしい作品",
                              slides: [blank(0, 0)],
                            };
                            setViewFilters({});
                            setFitRequest(undefined);
                            setDeferredFit(undefined);
                            setPdfResume(undefined);
                            setMapReturnScroll(undefined);
                            commitWorkbook(next);
                            setActiveId(next.slides[0].id);
                            setSelected(undefined);
                            setView("map");
                            notify(
                              "白紙の作品を作りました。前の作品は「もとに戻す」で戻せます。",
                            );
                          },
                        },
                        {
                          label: "開く",
                          action: () => jsonRef.current?.click(),
                        },
                        {
                          label: "教材スペックから作る",
                          detail:
                            "AIが作ったLessonSpec（貼り付け）を取り込み、教材に組み立て直す",
                          action: () => setLessonImport({ mode: "paste" }),
                        },
                        {
                          label: cloud.isHost
                            ? "PPTX／PDFを1行として読み込む"
                            : myAssignedRow(workbook)
                              ? "PPTX／PDFを自分の行に読み込む"
                              : "PPTX／PDFを読み込む",
                          detail: cloud.isHost
                            ? "今のシートの末尾に新しい行として追加"
                            : myAssignedRow(workbook)
                              ? "割り当てられた行に入ります"
                              : "ホストか、行を割り当てられた生徒だけが行えます",
                          action: () => pptxRowRef.current?.click(),
                        },
                        {
                          label: "JSONを現在のシートに追加",
                          detail: "行・列の配置を保ち、現在のシートの下に追加",
                          action: () => jsonAppendRef.current?.click(),
                        },

                        {
                          label: "JSONで保存",
                          detail:
                            "全シートのページ・写真。付箋・共有設定は含みません",
                          action: () => void download(),
                        },
                        {
                          label: "印刷・PDFで出力",
                          detail: "印刷・配布・提出する",
                          action: () => {
                            setPdfResume(undefined);
                            setToolsOpen("pdf");
                          },
                        },
                        {
                          label: "完全バックアップ（ZIP）・復元",
                          detail: "付箋・共有設定を含む保管と復旧",
                          action: () => setBackupOpen(true),
                        },
                        {
                          label: "保存した版",
                          detail: "版の保存・確認・別作品への復元",
                          action: () => setToolsOpen("history"),
                        },
                      ]}
                    />
                  </div>
                  {cloud.available && (
                    <button
                      className="button outline"
                      onClick={() => {
                        setCloudInitialTab(undefined);
                        cloud.panel = true;
                        cloud.error = "";
                        cloud.onState();
                        void cloud.refresh().catch((error: Error) => {
                          cloud.error = error.message;
                          cloud.onState();
                        });
                      }}
                    >
                      <Cloud size={17} />
                      <span>クラウド</span>
                    </button>
                  )}
                </div>
                <div className="header-pinned">
                  {followHeaderControls}
                  <div className="split-action present-action">
                    <button
                      className="button primary"
                      aria-label={
                        actionScope.kind === "filter"
                          ? `この${actionResolvedScope.ids.length}ページを発表`
                          : "発表する"
                      }
                      title={`${actionResolvedScope.summary}を縦横に移動して発表`}
                      disabled={!actionResolvedScope.ids.length}
                      onClick={() => startPresent()}
                    >
                      <Presentation size={iconSize} />
                      <span>
                        {actionScope.kind === "filter"
                          ? `この${actionResolvedScope.ids.length}ページを発表`
                          : "発表する"}
                      </span>
                    </button>
                    <ActionMenu
                      primary
                      label="発表方法を選ぶ"
                      items={[
                        {
                          label:
                            actionScope.kind === "filter"
                              ? "絞り込んだページを縦横に発表"
                              : "縦横に移動して発表",
                          detail: actionResolvedScope.summary,
                          disabled: !actionResolvedScope.ids.length,
                          action: () => startPresent(),
                        },
                        {
                          label: "ノートを見ながら発表する",
                          detail: `${actionResolvedScope.summary}・発表者用ノートを別ウィンドウで開く`,
                          disabled: !actionResolvedScope.ids.length,
                          action: () => startPresent(actionScope, "current", true),
                        },
                        {
                          label: "現在のページから縦横に発表",
                          detail: actionResolvedScope.summary,
                          disabled: !actionResolvedScope.ids.includes(slide.id),
                          action: () => startPresent(actionScope, "current"),
                        },
                        {
                          label: "現在の行の最初から発表",
                          detail: actionResolvedScope.summary,
                          disabled:
                            presentationStartId(
                              workbook,
                              actionResolvedScope.ids,
                              slide,
                              "row",
                            ) === undefined,
                          action: () => startPresent(actionScope, "row"),
                        },
                        ...(cloud.active && !cloud.isHost && !cloud.follow.active
                          ? [
                              {
                                label: "集合をかけて発表",
                                detail: myGatherRequest
                                  ? "先生の許可を待っています"
                                  : "先生に許可をもらうと、全員がこのページに集まって発表が始まります",
                                disabled: !!myGatherRequest,
                                action: () =>
                                  void cloud
                                    .requestGather({
                                      mode: "page" as const,
                                      sheetId:
                                        slide.sheetId ?? currentSheetId,
                                      pageId: slide.id,
                                    })
                                    .catch((error: Error) =>
                                      notify(error.message),
                                    ),
                              },
                            ]
                          : []),
                        ...(cloud.active && cloud.isHost && !cloud.follow.active
                          ? [
                              {
                                label: "集合をかけて発表",
                                detail:
                                  "全員をこのページに集めて、発表を始めます",
                                action: () => gatherAndPresent(),
                              },
                            ]
                          : []),
                        ...(actionScope.kind === "filter"
                          ? [
                              {
                                label: "シート全体を縦横に発表",
                                detail: `${activeSheet(workbook).name}・全${deck.slides.length}ページ`,
                                action: () =>
                                  startPresent(
                                    {
                                      kind: "sheet",
                                      sheetId: currentSheetId,
                                    },
                                    "head",
                                  ),
                              },
                            ]
                          : []),
                        ...(workbook.routes ?? []).map((r) => ({
                          label: `${r.name}で発表`,
                          detail: `保存した順番 · ${routeSlides(workbook, r).length}枚`,
                          disabled: !routeSlides(workbook, r).length,
                          action: () => startRoute(r.id),
                        })),
                        {
                          label: "発表ルートを編集",
                          detail: "発表するスライドと順番を決める",
                          action: () => setToolsOpen("routes"),
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </header>
            {followHostBar}
            {gatherBar}
            {cloud.active &&
              !cloud.recoveryOnly &&
              !(cloud.cacheRecovery && !cloud.cacheRecovery.stored) &&
              (cloud.needsAttention || cloud.canRetryConnection) && (
                <section
                  className="connection-notice"
                  aria-label="クラウド接続の状態"
                  role="status"
                >
                  <span>
                    {cloud.error ||
                      (cloud.needsAttention
                        ? "共有を停止しています。未送信の変更はJSONに保存してください。"
                        : "クラウドへ再接続しています。変更を保持したまま再試行します。")}
                  </span>
                  <div>
                    {cloud.canRetryConnection && (
                      <button
                        className="button outline"
                        onClick={() => cloud.retryConnection()}
                      >
                        接続を再試行
                      </button>
                    )}
                    <button
                      className="button outline"
                      onClick={() => void download()}
                    >
                      JSONを保存
                    </button>
                  </div>
                </section>
              )}
            {cloud.active && cloud.saveSnapshot.notesFailed > 0 && (
              <section
                className="connection-notice"
                aria-label="付箋の保存状態"
              >
                <span>
                  付箋{cloud.saveSnapshot.notesFailed}
                  件を保存できていません。JSONには付箋は含まれません。この画面を閉じずに再試行してください。
                </span>
                <button
                  className="button outline"
                  disabled={cloud.busy}
                  onClick={() => void cloud.run(() => cloud.retryNoteSaves())}
                >
                  付箋の保存を再試行
                </button>
              </section>
            )}
            {(deferredFit || pdfResume) && (
              <section
                className="connection-notice"
                aria-label="表示を修正した後の再開"
              >
                <span>修正後に、元の対象ページをもう一度確認できます。</span>
                {deferredFit && (
                  <button
                    className="button outline"
                    onClick={() => {
                      setFitRequest(deferredFit);
                      setDeferredFit(undefined);
                    }}
                  >
                    確認して発表を再開
                  </button>
                )}
                {pdfResume && (
                  <button
                    className="button outline"
                    onClick={() => setToolsOpen("pdf")}
                  >
                    PDFの準備を再開
                  </button>
                )}
                <button
                  className="quiet"
                  onClick={() => {
                    setDeferredFit(undefined);
                    setPdfResume(undefined);
                  }}
                >
                  取り消す
                </button>
              </section>
            )}
            {!cloud.recoveryOnly && <CacheRecoveryNotice cloud={cloud} />}
            {cloud.recoveryOnly && (
              <CloudRecoveryNotice
                key={cloud.active?.id}
                save={download}
                resume={() => {
                  if (
                    window.confirm(
                      "JSONが端末に保存されていることを確認しましたか？ クラウドの内容を開き直すと、画面と一時保存をクラウドの内容に置き換えます。",
                    )
                  )
                    void cloud.run(() => cloud.open(cloud.active!.id, true));
                }}
              />
            )}
            {view === "map" && (
              <ToolbarScroller label="全体マップのツールバー">
                {(toolbarRef) => (
                  <nav
                    className="view-bar map-workspace-bar"
                    aria-label="全体マップと編集の操作"
                    ref={toolbarRef as React.RefObject<HTMLElement | null>}
                  >
                    <div className="view-tabs">
                      <button
                        className={view === "map" ? "active" : ""}
                        onClick={() => switchWorkspace("map")}
                      >
                        <LayoutGrid size={16} />
                        全体マップ
                      </button>
                      <button
                        onClick={() => {
                          switchWorkspace("editor");
                        }}
                      >
                        <Type size={16} />
                        ページを編集
                      </button>
                    </div>
                    <ResponseFieldLauncher
                      disabled={cloud.viewingRevoked || cloud.recoveryOnly}
                    />
                    <SharedGalleryLaunchButton
                      onOpen={() => setResponseGalleryOpen(true)}
                    />
                    <div className="map-toolbar-slot" ref={setMapToolbarHost} />
                    {historyActions}
                  </nav>
                )}
              </ToolbarScroller>
            )}
          </>
        )}
        {help && view !== "present" && (
          <aside
            className="help-panel"
            aria-label="使い方"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeHelp();
              }
            }}
          >
            <div>
              <strong>よこに話題を、たてに発見を。</strong>
              <p>
                カードを押すと編集できます。右の＋で右に、下の＋で下にページを追加。
                <br />
                並べ替えはドラッグ、または「移動」→移動先をタップ。発表中は矢印キー・スワイプでも進めます。
                <br />
                マップはピンチで拡大すると編集画面へ、編集中はピンチインでマップへ戻ります。番号一覧や番号検索でも探せます。
                <br />
                編集中は文字・画像の上でも1本指でスワイプしてページを移動できます。タッチパッドは2本指で操作します。要素はタップして選び、選択枠の辺・四隅をドラッグしてサイズを変更します。Altキーを押しながら枠をドラッグすると移動できます。
              </p>
              <small>
                データはこのブラウザに保存されます。授業の終わりにはJSONファイルも保存しましょう。
              </small>
            </div>
            <button
              className="icon-button"
              ref={helpClose}
              aria-label="使い方を閉じる"
              onClick={closeHelp}
            >
              <X size={18} />
            </button>
          </aside>
        )}
        {importChoice && (
          <ImportRowChoiceDialog
            pageCount={importChoice.slides.length}
            sheetName={
              sheetList(workbook).find(
                (s) => s.id === importChoice.target.sheetId,
              )?.name ?? ""
            }
            rowNumber={importChoice.target.y + 1}
            onChoose={(mode) => {
              const choice = importChoice;
              setImportChoice(null);
              finishRowImport(
                choice.slides,
                choice.target,
                mode,
                choice.isPdf,
              );
            }}
            onCancel={() => setImportChoice(null)}
          />
        )}
        {backupOpen && (
          <BackupDialog
            cloud={cloud}
            close={() => setBackupOpen(false)}
            openLibrary={() => {
              setBackupOpen(false);
              setCloudInitialTab("library");
              cloud.panel = true;
              cloud.onState();
            }}
          />
        )}
        {cloud.panel && (
          <CloudPanel
            cloud={cloud}
            deck={workbook}
            onLocal={returnToLocal}
            initialTab={cloudInitialTab}
          />
        )}
        {view === "console" && cloud.active && (
          <TeacherConsole
            workbook={workbook}
            cloud={cloud}
            initialSlideId={slide.id}
            onOpenRecordSlide={(slideId) =>
              switchWorkspace("editor", slideId)
            }
            onGuestPolicy={(patch) =>
              commitWorkbook({ ...latestWorkbook.current, ...patch })
            }
            onClose={() => setView("map")}
            onOpenGallery={() => setResponseGalleryOpen(true)}
            groupShow={groupShow}
            onGroupShow={handleGroupShow}
            chartShow={chartShow}
            onChartShow={handleChartShow}
            editShow={editShow}
            onEditShow={handleEditShow}
            onSurveyInsert={(survey) => {
              if (!cloud.active || !cloud.isHost)
                throw new Error("挿入できるのは共有作品のホストだけです。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target) throw new Error("挿入先のページを開いてください。");
              const result = insertSurveyResults(
                current,
                target,
                survey,
                cloud.active.id,
              );
              if (!commitWorkbook(result.book, current, true))
                throw new Error(
                  "スライドを挿入できませんでした。保存状況を確認してください。",
                );
              if (String(view) === "present") {
                setSpeakerLaunch(undefined);
                setPresentation(undefined);
                setObjectTrail([]);
                setPendingPresentationLink(undefined);
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => {});
              }
              setSelected(undefined);
              setActiveId(result.first);
              setView("map");
              notify(
                survey.kind === "text"
                  ? "記述回答をスライドに挿入しました。挿入時点の内容を保存しています。"
                  : "集計グラフを挿入しました。アンケートの回答変更と自動連動します。",
              );
            }}
            onSurveyLink={(survey) => {
              if (!cloud.active || !cloud.isHost)
                throw new Error("ホストだけがグラフを連動できます。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target)
                throw new Error("連動するグラフのページを開いてください。");
              const next = linkSurveyResult(
                current,
                target,
                survey,
                cloud.active.id,
                selected,
              );
              if (
                !commitWorkbook(parseDeck(serializeDeck(next)), current, true)
              )
                throw new Error("グラフを連動できませんでした。");
              notify("既存のグラフをアンケートに連動しました。");
            }}
            onSurveyMutated={() => setSurveyRefresh((n) => n + 1)}
            onEmbedWorksheetResult={(sheet, field) => {
              if (!cloud.active || !cloud.isHost || sheet.status === "draft")
                throw new Error("ホストが受付を開始してから配置してください。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target || target.elements.length >= 200)
                throw new Error("配置先のページを確認してください。");
              const element: Element = {
                id: uid(),
                type: "chart",
                x: 120,
                y: 70,
                w: 720,
                h: 400,
                worksheetResult: {
                  deckId: cloud.active.id,
                  worksheetId: sheet.id,
                  fieldId: field.id,
                },
                chart: {
                  kind: "bar",
                  title: field.label.slice(0, 100),
                  series: field.options.map((label, index) => ({
                    id: `option-${index}`,
                    label: label.slice(0, 60),
                    value: 0,
                    color: chartColors[index % chartColors.length],
                  })),
                  showValues: true,
                  showLegend: true,
                },
              };
              const next = {
                ...current,
                slides: current.slides.map((s) =>
                  s.id === target.id
                    ? { ...s, elements: [...s.elements, element] }
                    : s,
                ),
              };
              if (
                !commitWorkbook(parseDeck(serializeDeck(next)), current, true)
              )
                throw new Error("グラフを配置できませんでした。");
              if (document.fullscreenElement)
                void document.exitFullscreen().catch(() => {});
              setSpeakerLaunch(undefined);
              setPresentation(undefined);
              setObjectTrail([]);
              setPendingPresentationLink(undefined);
              setSelected(element.id);
              setView("editor");
              notify(
                "集計グラフを配置しました。公開設定に応じて参加者に表示されます。",
              );
            }}
          />
        )}
        {view === "record" && cloud.active && (
          <LearningRecord
            deckId={cloud.active.id}
            isHost={cloud.isHost}
            onClose={() => setView("map")}
            onOpenSlide={(slideId) => switchWorkspace("editor", slideId)}
          />
        )}
        {view !== "present" && view !== "console" && view !== "record" && (
          <MapView
            toolbarHost={mapToolbarHost}
            readOnly={!!cloud.active && cloud.access.mode === "none"}
            remainingPages={Math.max(0, MAX_SLIDES - workbook.slides.length)}
            onBatchAxes={(axis, action, start, count) => {
              if (!cloud.isHost) return false;
              const current = sheetDeck(latestWorkbook.current);
              const result = commit(
                batchAxes(current, axis, action, start, count),
                current,
              );
              if (result)
                notify(
                  action === "add"
                    ? "行・列をまとめて追加しました。"
                    : "行・列の削除を受け付けました。もとに戻すこともできます。",
                );
              return result;
            }}
            onDeleteMany={(ids) => {
              const current = sheetDeck(latestWorkbook.current);
              if (
                ids.some((id) => {
                  const page = current.slides.find((s) => s.id === id);
                  return !page || !cloud.canEdit(page);
                })
              ) {
                notify(
                  "編集できないページが含まれています。選択を確認してください。",
                );
                return false;
              }
              return commit(removeSelectedPages(current, ids), current);
            }}
            lockedFilter={forceAssigned}
            scope={mapResolvedScope}
            presentationStartId={mapResolvedScope.ids[0]}
            restoreScroll={mapReturnScroll}
            assignment={
              cloud.active
                ? assignmentReadiness(
                    workbook,
                    cloud.access,
                    activeSheet(workbook).id,
                  )
                : undefined
            }
            assignmentChecking={
              !cloud.doc && new URL(location.href).searchParams.has("room")
            }
            onAssignmentSheet={selectSheet}
            assignedIds={assignedSlides(
              deck,
              cloud.active ? cloud.access : hostAccess(),
            ).map((s) => s.id)}
            onCompare={(ids) => {
              if (ids.length < 2 || ids.length > 4) return;
              setCompareIds(ids);
              setToolsOpen("compare");
            }}
            key={activeSheet(workbook).id}
            visible={view === "map"}
            headingEditable={cloud.isHost}
            footerLabel={(page) =>
              thumbnailLabel(page, cloud.accountLabels, workbook)
            }
            footerEditable={(page) => cloud.canEdit(page)}
            onFooterChange={changeFooter}
            accountsAvailable={!!cloud.active}
            rowAccounts={cloud.rowAccounts[activeSheet(workbook).id]}
            onHeadingChange={(patch) => {
              if (!cloud.isHost) return;
              const book = latestWorkbook.current,
                current = activeSheet(book);
              commitWorkbook({
                ...book,
                sheets: sheetList(book).map((sheet) =>
                  sheet.id === current.id ? { ...sheet, ...patch } : sheet,
                ),
              });
            }}
            filter={sheetFilter?.filter}
            onFilterChange={setMapFilter}
            filterEditor={filterEditor}
            onFilterEditorChange={setFilterEditor}
            deck={studentMapDeck}
            activeId={activeId}
            dropTargetId={mapDropTargetId}
            objectDropActive={!!dragMove}
            moving={moving}
            onMove={setMoving}
            dropAt={dropAt}
            onInsertMove={(id, x, y) => {
              moveEditorItem({ kind: "page", id }, x, y, "insert");
              setMoving(undefined);
            }}
            add={add}
            onEdit={(id, rect) => switchWorkspace("editor", id, rect)}
            onSelect={selectEditorPage}
            onAddCell={(x, y) => {
              if (deck.slides.length < MAX_SLIDES)
                commit({ ...deck, slides: [...deck.slides, blank(x, y)] });
              else notify(`ページは${MAX_SLIDES}枚までです。`);
            }}
            zoomSteps={preferences.zoomSteps}
            onZoomSteps={(steps) => {
              setPreferences((previous) => ({
                ...previous,
                zoomSteps: steps,
              }));
              setMapScale((current) =>
                current === 0 ? 0 : closestZoom(steps, current * 100) / 100,
              );
            }}
            scale={mapScale}
            onScale={setMapScale}
            onOpenMenu={openThumbnailMenu}
          />
        )}
        {dragMove && (
          <DragGhost
            elements={dragMove.elements}
            x={ghostPoint.x}
            y={ghostPoint.y}
          />
        )}
        {view === "editor" && !navigationDeck.slides.length && (
          <main className="editor-main filtered-editor-empty">
            <PageScopeSummary scope={actionResolvedScope} />
            {actionResolvedScope.issues.length > 0 && (
              <p role="status">{actionResolvedScope.issues.join(" ")}</p>
            )}
            {historyActions}
            <p>フィルタ対象のページがありません。</p>
            <button onClick={() => switchWorkspace("map")}>全体マップへ</button>
            <button onClick={() => setFilterEditor(false)}>
              すべてのページを編集
            </button>
          </main>
        )}
        {view === "editor" && navigationDeck.slides.length > 0 && (
          <SlideEditSlide slideId={slide?.id} />
        )}
        {view === "editor" && navigationDeck.slides.length > 0 && (
          <Editor
            scope={actionResolvedScope}
            editable={cloud.canEdit(slide!)}
            onUndo={undo}
            onRedo={redo}
            onReplaceImage={(file, id) => {
              void addImage(file, id);
            }}
            onBackgroundImage={(file) => {
              void setSlideBackgroundImage(file);
            }}
            onFooterChange={changeFooter}
            cloud={cloud.active ? cloud : undefined}
            deck={deck}
            navigationDeck={navigationDeck}
            filtered={editorFiltered}
            filterAvailable={!!sheetFilter?.filter}
            onToggleFilter={() => setFilterEditor(!filterEditor)}
            slide={slide}
            selected={selected}
            selectedIds={selectionIds.filter((id) =>
              slide.elements.some((e) => e.id === id),
            )}
            setSelected={(id, additive, inside) => {
              editorNavigationActive.current = false;
              selectObjects(id, additive, inside);
            }}
            setSelectedMany={(ids) => {
              editorNavigationActive.current = false;
              const next = expandGroups(
                slide.elements,
                ids.filter((id) => slide.elements.some((e) => e.id === id)),
              );
              setSelectionIds(next);
              setPrimarySelected(next.at(-1));
            }}
            onArrange={arrangeObjects}
            onMatchSize={matchObjectSizes}
            onFormatTexts={(patch) =>
              updateSlide({
                elements: formatSelectedText(
                  slide.elements,
                  selectionIds,
                  patch,
                ),
              })
            }
            onFormatShapes={(patch) =>
              updateSlide({
                elements: formatSelectedShapes(
                  slide.elements,
                  selectionIds,
                  patch,
                ),
              })
            }
            linkDeck={
              forceAssigned
                ? {
                    ...workbook,
                    slides: workbook.slides.filter((s) =>
                      canEdit(cloud.access, s, workbook),
                    ),
                  }
                : workbook
            }
            onOpenLink={openObjectLink}
            onInsertStructure={insertStructure}
            onGroup={groupSelection}
            onUngroup={ungroupSelection}
            onSelectGroup={() => selected && selectObjects(selected)}
            onDuplicate={duplicateSelection}
            onCopy={copyObjectsWithButton}
            onPaste={pasteObjectSelection}
            canPaste={clipboardMatches}
            onDeleteSelection={deleteSelection}
            onDragExitToMap={startDragMoveToMap}
            updateSlide={updateSlide}
            updateElement={updateElement}
            onFormSaved={syncSavedForm}
            onSeparateWorksheet={separateWorksheetOnSlide}
            addElement={addElement}
            addTable={addTable}
            pageAddition={
              forceAssigned
                ? {
                    mode: workbook.guestPageCreation ?? "append",
                    canAdd: (x, y) => assignedPageAt(x, y, true),
                    add: (x, y) => assignedPageAt(x, y),
                  }
                : undefined
            }
            onInsert={insertEditorLine}
            onCreate={createEditorPage}
            onBack={(rect) => switchWorkspace("map", slide.id, rect)}
            onImagePicker={() => imageRef.current?.click()}
            onFileDrop={(file) => {
              void addImage(file);
            }}
            onSelectSlide={selectEditorPage}
            onNavigate={navigateEditor}
            onMove={moveEditorItem}
            onToggleLinkedRows={toggleLinkedRows}
            onOpenMenu={openThumbnailMenu}
            menuOpen={!!thumbnailMenu}
            historyActions={editorUndoRedo}
            helpActions={editorHelp}
            railCollapsed={preferences.railCollapsed}
            railNumbers={preferences.railNumbers}
            onToggleRailNumbers={() =>
              setPreferences((previous) => ({
                ...previous,
                railNumbers: !previous.railNumbers,
              }))
            }
            railScale={preferences.railScale}
            onRailScale={(railScale) =>
              setPreferences((previous) => ({ ...previous, railScale }))
            }
            inspectorCollapsed={preferences.inspectorCollapsed}
            inspectorScale={preferences.inspectorScale}
            onInspectorScale={(inspectorScale) =>
              setPreferences((previous) => ({ ...previous, inspectorScale }))
            }
            onToggleRail={() =>
              setPreferences((previous) => ({
                ...previous,
                railCollapsed: !previous.railCollapsed,
              }))
            }
            onToggleInspector={() =>
              setPreferences((previous) => ({
                ...previous,
                inspectorCollapsed: !previous.inspectorCollapsed,
              }))
            }
          />
        )}
        {view === "present" &&
          presenting?.slide &&
          presenting.pages.length > 0 &&
          presentation && (
            <PresentationView
              followControls={followControls}
              speakerLaunch={speakerLaunch}
              onOpenLink={openObjectLink}
              onLinkBack={objectTrail.length ? backFromObjectLink : undefined}
              deck={presenting.deck}
              slide={presenting.slide}
              direction={direction}
              go={go}
              exitPresent={() => exitPresent()}
              route={
                presentation.mode === "route" ? presenting.pages : undefined
              }
              scopeLabel={presentation.label}
              scopeCount={presenting.pages.length}
              external={presenting.external}
              pendingLink={
                pendingPresentationLink
                  ? workbook.slides.find(
                      (s) => s.id === pendingPresentationLink,
                    )
                  : undefined
              }
              onConfirmLink={() =>
                pendingPresentationLink &&
                followPresentationLink(pendingPresentationLink)
              }
              onCancelLink={() => setPendingPresentationLink(undefined)}
            />
          )}
        {view === "present" &&
          cloud.isHost &&
          gatherRequests.length > 0 && (
            <div
              className="gather-request-popup"
              role="dialog"
              aria-label="集合をかけて発表の申請"
            >
              <p className="gather-request-popup-title">
                発表の申請が届いています
              </p>
              {gatherRequests.map(gatherRequestRow)}
            </div>
          )}
        {view !== "present" && view !== "console" && (
          <SheetTabs
            readOnly={!cloud.isHost}
            sheets={sheetList(workbook)}
            activeId={activeSheet(workbook).id}
            onSelect={selectSheet}
            onAction={sheetAction}
          />
        )}
        {flight && (
          <WorkspaceTransition
            flight={flight}
            done={() => setFlight(undefined)}
          />
        )}
        {notice && (
          <div role="status" className="toast">
            {notice}
            {noticeLibrary && (
              <button
                onClick={() => {
                  setCloudInitialTab("library");
                  cloud.panel = true;
                  cloud.onState();
                  void cloud.refresh().catch((error) => notify(error.message));
                  setNotice("");
                }}
              >
                作品一覧を開く
              </button>
            )}
            <button aria-label="通知を閉じる" onClick={() => setNotice("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {fitRequest && (
          <FitReview
            pages={fitRequest.ids.flatMap((id) => {
              const p = workbook.slides.find((s) => s.id === id);
              return p ? [p] : [];
            })}
            onCancel={() => setFitRequest(undefined)}
            onContinue={() => {
              const request = fitRequest;
              const checked = workbook.slides.filter((s) =>
                  request.ids.includes(s.id),
                ),
                current = latestWorkbook.current.slides.filter((s) =>
                  request.ids.includes(s.id),
                );
              if (fitKey(checked) !== fitKey(current)) {
                setFitRequest({ ...request });
                return;
              }
              setFitRequest(undefined);
              launchPresentation(
                request.ids,
                request.label,
                request.mode,
                request.startId,
                request.withNotes,
              );
            }}
            onEdit={(issue) => {
              setDeferredFit(fitRequest);
              setFitRequest(undefined);
              fixFitIssue(issue);
            }}
          />
        )}
        {toolsOpen && (
          <Suspense
            fallback={<div role="status">ツールを読み込んでいます…</div>}
          >
            <SlideActionDialog
              key={toolsOpen}
              mode={toolsOpen}
              defaultScope={
                toolsOpen === "pdf" && pdfResume ? pdfResume.scope : actionScope
              }
              initialIds={
                toolsOpen === "pdf"
                  ? pdfResume?.ids
                  : toolsOpen === "compare"
                    ? compareIds
                    : undefined
              }
              onFixIssue={(issue, scope, ids) => {
                setPdfResume({ scope, ids });
                setToolsOpen(undefined);
                fixFitIssue(issue);
              }}
              filterScope={
                toolsOpen === "pdf" && pdfResume?.scope.kind === "filter"
                  ? pdfResume.scope
                  : mapScope.kind === "filter"
                    ? mapScope
                    : undefined
              }
              access={cloud.active ? cloud.access : hostAccess()}
              book={workbook}
              latestBook={() => latestWorkbook.current}
              cloud={cloud}
              close={() => {
                setToolsOpen(undefined);
                setPdfResume(undefined);
              }}
              commit={commitWorkbook}
              present={startRoute}
              restoreLocal={(restored) => {
                setPast([]);
                setFuture([]);
                setWorkbook(restored);
                setActiveId(sheetDeck(restored).slides[0].id);
                setViewFilters({});
                setFitRequest(undefined);
                setDeferredFit(undefined);
                setPdfResume(undefined);
                setMapReturnScroll(undefined);
                setToolsOpen(undefined);
              }}
            />
          </Suspense>
        )}
        {thumbnailMenu && view !== "present" && (
          <ThumbnailMenu
            deck={deck}
            readOnly={!!cloud.active && cloud.access.mode === "none"}
            showColumnDelete={view === "editor" || view === "map"}
            canDeleteColumn={cloud.isHost}
            showHideActions={cloud.isHost || !cloud.active}
            menu={thumbnailMenu}
            onClose={() => setThumbnailMenu(undefined)}
            onAction={thumbnailAction}
          />
        )}
        {protectSaved && view !== "present" && (
          <div className="recovery-banner">
            元データを保持しています。
            <button
              onClick={() => {
                setProtectSaved(false);
                notify("現在の作品で自動保存を再開しました。");
              }}
            >
              現在の作品で自動保存を再開
            </button>
          </div>
        )}
      </div>
      {responseGalleryOpen && (
        <ResponseGalleryView
          key={cloud.active?.id}
          onClose={() => {
            setResponseGalleryOpen(false);
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLButtonElement>(
                  ".response-field-launch:not(:disabled)",
                )
                ?.focus(),
            );
          }}
        />
      )}
      <ActivitiesPanel
        onOpenConsole={() => setView("console")}
        hasSurveys={
          surveyData.deckId === cloud.active?.id &&
          surveyData.userId === cloud.user?.id
            ? surveyData.surveys.some((s) => s.status !== "draft")
            : false
        }
        apps={
          <EmbedPanel
            signedIn={!!cloud.user}
            onEmbed={(url: string, label?: string) => {
              if (cloud.active && !cloud.isHost)
                throw new Error("ホストだけがアプリを配置できます。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target || target.elements.length >= 200)
                throw new Error(
                  "配置先のページを確認してください。1ページ200要素までです。",
                );
              const binding = parseEmbedBinding({ url });
              const element: Element = {
                id: uid(),
                type: "shape",
                shape: "rounded",
                x: 110,
                y: 60,
                w: 740,
                h: 420,
                fill: "#ffffff",
                stroke: "#587d59",
                color: "#173d38",
                fontSize: 20,
                text: `アプリ：${label || embedHostName(binding.url)}`,
                embed: binding,
              };
              const next = {
                ...current,
                slides: current.slides.map((s) =>
                  s.id === target.id
                    ? { ...s, elements: [...s.elements, element] }
                    : s,
                ),
              };
              if (
                !commitWorkbook(parseDeck(serializeDeck(next)), current, true)
              )
                throw new Error("アプリを配置できませんでした。");
              setSelected(element.id);
              setView("editor");
              notify(
                "アプリをスライドに配置しました。開いた画面でそのまま操作できます。",
              );
            }}
          />
        }
        fields={
          <ResponseFieldCreator
            key={`${cloud.active?.id}:${slide.id}`}
            slide={slide}
            onPlace={(elements) => {
              if (slide.elements.length + elements.length > 200)
                throw Error("1ページの要素は200個までです。");
              insertStructure(elements);
              setView("editor");
            }}
          />
        }
        create={
          cloud.isHost ? (
            <QuestionCreate deckId={cloud.active?.id ?? ""} />
          ) : null
        }
        results={
          cloud.isHost ? (
            <QuestionResults deckId={cloud.active?.id ?? ""} />
          ) : null
        }
        editslide={
          <EditSlidePanel
            currentSlide={() =>
              latestWorkbook.current.slides.find(
                (s) => s.id === latestSlideId.current,
              )
            }
            slideExists={(id) =>
              latestWorkbook.current.slides.some((s) => s.id === id)
            }
          />
        }
        prevanswer={
          <PrevAnswerCreator
            key={`${cloud.active?.id}:${slide.id}`}
            onPlace={(elements) => {
              if (slide.elements.length + elements.length > 200)
                throw Error("1ページの要素は200個までです。");
              insertStructure(elements);
              setView("editor");
              notify(
                "「前の自分の回答」を配置しました。生徒の画面には本人の前の回答が表示されます。",
              );
            }}
          />
        }
        gallery={
          <ResponseGalleryPanel
            deck={workbook}
            onOpenGallery={() =>
              requestAnimationFrame(() => setResponseGalleryOpen(true))
            }
          />
        }
        key={`${cloud.active?.id ?? "local"}:${cloud.user?.id ?? ""}`}
        worksheet={
          <WorksheetPanel
            host={cloud.isHost}
            onEmbed={worksheetProps.onEmbed}
            onFormSaved={syncSavedForm}
            onWorksheetMerged={rebindMergedSheet}
          />
        }
        thinking={
          <ThinkingPanel
            host={cloud.isHost}
            onEmbed={(tool: ThinkingView) => {
              if (!cloud.active || !cloud.isHost || tool.status === "draft")
                throw new Error("ホストが受付を開始してから配置してください。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target || target.elements.length >= 200)
                throw new Error(
                  "配置先のページを確認してください。1ページ200要素までです。",
                );
              const element: Element = {
                id: uid(),
                type: "shape",
                shape: "rounded",
                x: 60,
                y: 50,
                w: 840,
                h: 440,
                fill: "#ffffff",
                stroke: "#7a6a9a",
                color: "#2e2440",
                fontSize: 24,
                text: `思考ツール：${tool.definition.title}`,
                thinking: parseThinkingBinding({
                  deckId: cloud.active.id,
                  toolId: tool.id,
                  title: tool.definition.title,
                  template: tool.template,
                  unit: tool.unit,
                  definition: tool.definition,
                }),
              };
              const next = {
                ...current,
                slides: current.slides.map((s) =>
                  s.id === target.id
                    ? { ...s, elements: [...s.elements, element] }
                    : s,
                ),
              };
              if (
                !commitWorkbook(parseDeck(serializeDeck(next)), current, true)
              )
                throw new Error("思考ツールを配置できませんでした。");
              if (view === "present") {
                setSpeakerLaunch(undefined);
                setPresentation(undefined);
                setObjectTrail([]);
                setPendingPresentationLink(undefined);
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => {});
              }
              setSelected(element.id);
              setView("editor");
              notify(
                "思考ツールをスライドに配置しました。生徒が点を置いて考えを表せます。",
              );
            }}
            onEmbedWebbing={(map: WebbingView) => {
              if (!cloud.active || !cloud.isHost || map.status === "draft")
                throw new Error("ホストが受付を開始してから配置してください。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target || target.elements.length >= 200)
                throw new Error(
                  "配置先のページを確認してください。1ページ200要素までです。",
                );
              const element: Element = {
                id: uid(),
                type: "shape",
                shape: "rounded",
                x: 60,
                y: 50,
                w: 840,
                h: 440,
                fill: "#ffffff",
                stroke: "#587d59",
                color: "#173d38",
                fontSize: 24,
                text: `ウェブマップ：${map.title}`,
                webbing: parseWebbingBinding({
                  deckId: cloud.active.id,
                  mapId: map.id,
                  title: map.title,
                }),
              };
              const next = {
                ...current,
                slides: current.slides.map((s) =>
                  s.id === target.id
                    ? { ...s, elements: [...s.elements, element] }
                    : s,
                ),
              };
              if (
                !commitWorkbook(parseDeck(serializeDeck(next)), current, true)
              )
                throw new Error("ウェビングマップを配置できませんでした。");
              if (view === "present") {
                setSpeakerLaunch(undefined);
                setPresentation(undefined);
                setObjectTrail([]);
                setPendingPresentationLink(undefined);
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => {});
              }
              setSelected(element.id);
              setView("editor");
              notify(
                "ウェビングマップをスライドに配置しました。全員が同じマップに書き込めます。",
              );
            }}
          />
        }
        survey={
          <SurveyPanel
            onFormSaved={syncSavedForm}
            key={`${cloud.active?.id ?? "local"}:${cloud.user?.id ?? ""}`}
            deckId={cloud.active?.id}
            userId={cloud.user?.id}
            onData={setSurveyData}
            refreshToken={surveyRefresh}
            pollActive={
              !!displayedFormSlide?.elements.some(
                (e) =>
                  e.survey ||
                  e.surveyResult ||
                  e.responseField?.source === "survey",
              )
            }
            onEmbed={(survey) => {
              if (!cloud.active || !cloud.isHost || survey.status === "draft")
                throw new Error("ホストが受付を開始してから配置してください。");
              const current = latestWorkbook.current;
              const target = current.slides.find(
                (s) => s.id === latestSlideId.current,
              );
              if (!target || target.elements.length >= 200)
                throw new Error(
                  "配置先のページを確認してください。1ページ200要素までです。",
                );
              const element: Element = {
                id: uid(),
                type: "shape",
                shape: "rounded",
                x: 60,
                y: 50,
                w: 840,
                h: 440,
                fill: "#ffffff",
                stroke: "#587d59",
                color: "#173d38",
                fontSize: 24,
                text: `アンケート：${survey.question}\n${survey.options.join(" / ")}`,
                survey: parseSurveyBinding({
                  deckId: cloud.active.id,
                  surveyId: survey.id,
                  question: survey.question,
                  kind: survey.kind,
                  options: survey.options,
                }),
              };
              const next = {
                ...current,
                slides: current.slides.map((s) =>
                  s.id === target.id
                    ? { ...s, elements: [...s.elements, element] }
                    : s,
                ),
              };
              if (
                !commitWorkbook(parseDeck(serializeDeck(next)), current, true)
              )
                throw new Error("アンケートを配置できませんでした。");
              if (view === "present") {
                setSpeakerLaunch(undefined);
                setPresentation(undefined);
                setObjectTrail([]);
                setPendingPresentationLink(undefined);
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => {});
              }
              setSelected(element.id);
              setView("editor");
              notify(
                "アンケートをスライドに配置しました。部品の入力欄以外をドラッグして位置を変え、枠でサイズ変更でき、その場で回答できます。",
              );
            }}
            host={cloud.isHost}
            blocked={cloud.viewingRevoked || cloud.recoveryOnly}
          />
        }
      />
      {cloud.active && !cloud.isHost && cloud.follow.active && (
        <HostFollowView
          key={cloud.follow.sessionId}
          book={workbook}
          deckId={cloud.active.id}
          state={cloud.follow}
          meId={cloud.user?.id ?? ""}
          actions={{
            request: () => cloud.requestPresent(),
            cancelRequest: () => cloud.cancelPresentRequest(),
            release: () => cloud.releasePresent(),
            move: (target) => cloud.presentMove(target),
          }}
        />
      )}
      {historyPending && (
        <div className="toast" role="status">
          削除前の版を保存しています…
        </div>
      )}
      {updatesOpen && (
        <Suspense
          fallback={
            <div className="release-history" role="status">
              更新履歴を読み込み中…
            </div>
          }
        >
          <ReleaseHistory onClose={closeUpdates} />
        </Suspense>
      )}
      {lessonImport && (
        <LessonImportDialog
          state={lessonImport}
          onClose={() => setLessonImport(null)}
          onOpen={(deck) => {
            setLessonImport(null);
            void openLessonDeck(deck);
          }}
        />
      )}
      {deckSizeOpen && (
        <DeckSizeDialog deck={workbook} close={() => setDeckSizeOpen(false)} />
      )}
    </CloudDocument.Provider>,
  );
  const providers = createElement(AnswerProvider, {
    deckId: cloud.active?.id,
    userId: cloud.user?.id,
    enabled: !!cloud.active && !cloud.viewingRevoked && !cloud.recoveryOnly,
    children: createElement(
      DeckPollProvider,
      {
        deckId: cloud.active?.id,
        userId: cloud.user?.id,
        blocked: cloud.viewingRevoked || cloud.recoveryOnly,
      },
      createElement(
        WorksheetProvider,
        worksheetProps,
        createElement(
          WebbingProvider,
          {
            deckId: cloud.active?.id,
            userId: cloud.user?.id,
            host: cloud.isHost,
            blocked: cloud.viewingRevoked || cloud.recoveryOnly,
            pollActive: !!displayedFormSlide?.elements.some((e) => e.webbing),
          },
          createElement(
            GroupsProvider,
            {
              deckId: cloud.active?.id,
              userId: cloud.user?.id,
              host: cloud.isHost,
              blocked: cloud.viewingRevoked || cloud.recoveryOnly,
              pollActive: !!displayedFormSlide?.elements.some((e) => e.webbing),
            },
            createElement(
              ThinkingProvider,
              {
                deckId: cloud.active?.id,
                userId: cloud.user?.id,
                host: cloud.isHost,
                blocked: cloud.viewingRevoked || cloud.recoveryOnly,
                pollActive: !!displayedFormSlide?.elements.some(
                  (e) => e.thinking,
                ),
              },
              createElement(
                EditSlideProvider,
                {
                  deckId: cloud.active?.id,
                  userId: cloud.user?.id,
                  host: cloud.isHost,
                  blocked: cloud.viewingRevoked || cloud.recoveryOnly,
                  pollActive: view === "editor",
                },
                createElement(ActivityPanelProvider, { children: content }),
              ),
            ),
          ),
        ),
      ),
    ),
  });
  return createElement(DisplayModeContext.Provider, {
    value: displayMode,
    children: providers,
  });
}
