import { useWorksheets } from "./WorksheetContext";
import { isSlideHidden } from "./hiddenSlides";
import { SurveySlideContext } from "./SurveySlideContext";
import { api } from "./cloud";
import type { FormDraft } from "./formEditing";
import type { WorksheetView } from "./worksheets";
import type { WorksheetDefinition } from "./worksheets";
import type { SurveyView } from "./surveys";
import { ToolbarScroller } from "./ToolbarScroller";
import { ResponseFieldLauncher } from "./ResponseFieldLauncher";
import { ResponseFieldAppearance } from "./ResponseFieldTools";
import { InkControls } from "./InkControls";
import { emptyInkImage } from "./InkObject";
import { EditorInspector, TableInspector } from "./EditorInspector";
import {
  EmbedSidebarEditor,
  SurveySidebarEditor,
  WorksheetSidebarEditor,
} from "./FormSidebarEditor";
import type { ResolvedPageScope } from "./pageScope";
import { PageScopeSummary } from "./PageScopeSummary";
import { resolveConnections } from "./structureData";
import {
  StructureInsert,
  GroupControls,
  ConnectorControls,
  ChartControls,
  ObjectLinkControls,
} from "./StructureTools";
import { pasteTable, MAX_CELL_TEXT } from "./tableData";
import { uid } from "./model";
import { TextSelectionControls } from "./TextSelectionControls";
import type { TextController } from "./TextSelectionControls";
import { TableCellControls } from "./TableCellControls";
import type { CellSelection } from "./TableCellControls";
import { ImageControls } from "./ImageTools";
import { LinePalette, Palette, ShapePalette } from "./ObjectPalette";
import { ObjectLayout, StrokeControls } from "./ObjectLayout";
import { MultiFormatting } from "./MultiFormatting";
import type { MultiTextPatch } from "./multiFormatting";
import type { Arrange } from "./objectEditing";
import type { MatchSize } from "./structuredEditing";
import { TableInsert, TableControls } from "./TableTools";
import { useContext, useEffect, useId, useRef, useState } from "react";
import {
  clampInspectorScale,
  DEFAULT_INSPECTOR_SCALE,
  MAX_INSPECTOR_SCALE,
  MIN_INSPECTOR_SCALE,
} from "./workspacePreferences";
import type { ReactNode } from "react";
import {
  NotebookPen,
  Pencil,
  ArrowLeft,
  Filter,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  ImagePlus,
  Link2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Type,
  Users,
  EyeOff,
  Minus,
  Plus,
} from "lucide-react";
import type { Deck, Element, Shape, Slide } from "./model";
import { Canvas } from "./Canvas";
import { EditorPager } from "./EditorPager";
import { useFitCanvas } from "./useFitCanvas";
import type { CloudWorkspace } from "./cloud";
import { thumbnailAccountNames, thumbnailLabel } from "./ThumbnailFooter";
import { SlideComments } from "./SlideComments";
import { StickyNote } from "lucide-react";
import type { RailPageAddition } from "./SlideRail";
import { SlideRail } from "./SlideRail";
import type { RailDragSource } from "./RailDrag";
import type { OpenThumbnailMenu } from "./ThumbnailMenu";
import { BackgroundImageControls } from "./BackgroundImageControls";
const ZOOM_RUNGS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 2.5, 3];
const colors = [
  "#ffffff",
  "#e5f0dc",
  "#e7efea",
  "#f8eddc",
  "#f4e5e4",
  "#e4eaf6",
  "#173d38",
  "#d6bc94",
];
interface EditorProps {
  pageAddition?: RailPageAddition;
  scope: ResolvedPageScope;
  editable: boolean;
  linkDeck: Deck;
  onOpenLink: (id: string) => void;
  onInsertStructure: (elements: Element[]) => void;
  onGroup: () => void;
  onUngroup: () => void;
  onSelectGroup: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReplaceImage: (file: File, id: string) => void;
  /** Choose a background image for the current slide (App's image path). */
  onBackgroundImage?: (file: File) => void;
  onFooterChange: (id: string, text: string) => void;
  cloud?: CloudWorkspace;
  deck: Deck;
  navigationDeck: Deck;
  filtered: boolean;
  filterAvailable: boolean;
  onToggleFilter: () => void;
  slide: Slide;
  selected?: string;
  selectedIds: string[];
  setSelected: (id?: string, additive?: boolean, inside?: boolean) => void;
  setSelectedMany: (ids: string[]) => void;
  onArrange: (action: Arrange) => void;
  onMatchSize: (referenceId: string, mode: MatchSize) => void;
  onFormatTexts: (patch: MultiTextPatch) => void;
  onFormatShapes: (patch: {
    shape?: Shape;
    fill?: string;
    stroke?: string;
  }) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  canPaste: boolean;
  onDeleteSelection: () => void;
  onDragExitToMap?: (
    elements: Element[],
    point: { x: number; y: number },
  ) => void;
  updateSlide: (patch: Partial<Slide>) => void;
  updateElement: (patch: Partial<Element>) => void;
  onFormSaved: (draft: FormDraft) => boolean;
  onSeparateWorksheet: (
    elementId: string,
    definition: WorksheetDefinition,
  ) => void;
  addElement: (
    type: "text" | "shape" | "line",
    shape?: Shape,
    lineKind?: Element["lineKind"],
    endArrow?: Element["endArrow"],
    startArrow?: Element["startArrow"],
  ) => void;
  addTable: (rows: number, columns: number) => void;
  onBack: (rect?: DOMRect) => void;
  onImagePicker: () => void;
  onFileDrop: (file: File) => void;
  onSelectSlide: (id: string) => void;
  onInsert: (axis: "row" | "column", index: number, cross: number) => boolean;
  onCreate: (x: number, y: number) => boolean;
  onMove: (
    source: RailDragSource,
    x: number,
    y: number,
    mode?: "swap" | "insert",
  ) => boolean;
  onNavigate: (dx: number, dy: number) => Slide | undefined;
  onToggleLinkedRows: () => void;
  onOpenMenu: OpenThumbnailMenu;
  menuOpen: boolean;
  historyActions: ReactNode;
  helpActions: ReactNode;
  railCollapsed: boolean;
  railScale: number;
  railNumbers: boolean;
  onToggleRailNumbers: () => void;
  onRailScale: (scale: number) => void;
  inspectorCollapsed: boolean;
  inspectorScale: number;
  onInspectorScale: (scale: number) => void;
  onToggleRail: () => void;
  onToggleInspector: () => void;
}
export function Editor({
  scope,
  editable,
  linkDeck,
  onOpenLink,
  onInsertStructure,
  onGroup,
  onUngroup,
  onSelectGroup,
  onUndo,
  onRedo,
  onReplaceImage,
  onBackgroundImage,
  onFooterChange,
  cloud,
  deck,
  navigationDeck,
  filtered,
  filterAvailable,
  onToggleFilter,
  slide,
  selected,
  selectedIds,
  setSelected,
  setSelectedMany,
  onArrange,
  onMatchSize,
  onFormatTexts,
  onFormatShapes,
  onDuplicate,
  onCopy,
  onPaste,
  canPaste,
  onDeleteSelection,
  onDragExitToMap,
  updateSlide,
  updateElement,
  onFormSaved,
  onSeparateWorksheet,
  addElement,
  addTable,
  onBack,
  onImagePicker,
  onFileDrop,
  onSelectSlide,
  onInsert,
  pageAddition,
  onCreate,
  onMove,
  onNavigate,
  onToggleLinkedRows,
  onOpenMenu,
  menuOpen,
  historyActions,
  helpActions,
  railCollapsed,
  railScale,
  railNumbers,
  onToggleRailNumbers,
  onRailScale,
  inspectorCollapsed,
  inspectorScale,
  onInspectorScale,
  onToggleRail,
  onToggleInspector,
}: EditorProps) {
  const worksheets = useWorksheets();
  const surveyContext = useContext(SurveySlideContext);
  const [imageCropping, setImageCropping] = useState(false);
  const [formDraft, setFormDraft] = useState<FormDraft>();
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [separatingWorksheet, setSeparatingWorksheet] = useState(false);
  const [inspectorDraft, setInspectorDraft] = useState<number>();
  const [inspectorPane, setInspectorPane] = useState<{
    key: string;
    pane: "prelude" | "element";
  }>({ key: "", pane: "prelude" });
  const inspectorPaneId = useId();
  const inspectorResize = useRef<{
    id: number;
    x: number;
    scale: number;
    baseWidth: number;
    next: number;
  }>(undefined);
  const inspectorRef = useRef<HTMLElement>(null);
  const displayedInspectorScale = inspectorDraft ?? inspectorScale;
  function finishInspectorResize(
    event: React.PointerEvent<HTMLDivElement>,
    cancel = false,
  ) {
    const drag = inspectorResize.current;
    if (!drag || event.pointerId !== drag.id) return;
    inspectorResize.current = undefined;
    setInspectorDraft(undefined);
    if (!cancel) onInspectorScale(drag.next);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }
  async function separateCurrentWorksheet(element: Element) {
    if (!element.worksheet || separatingWorksheet) return;
    setSeparatingWorksheet(true);
    setFormError("");
    try {
      const sheets = await worksheets.refresh();
      const sheet = sheets.find(
        (item) => item.id === element.worksheet!.worksheetId,
      );
      if (!sheet) throw Error("ワークシートを読み込んでからお試しください。");
      onSeparateWorksheet(element.id, sheet);
    } catch (error) {
      setFormError((error as Error).message);
    } finally {
      setSeparatingWorksheet(false);
    }
  }
  const formDirty =
    !!formDraft &&
    JSON.stringify(formDraft.value) !== JSON.stringify(formDraft.expected);
  useEffect(() => {
    if (!formDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [formDirty]);
  function leaveEditor(rect?: DOMRect) {
    if (
      formDirty &&
      !window.confirm(
        "フォームの文章の変更はまだ保存されていません。編集を終了しますか？",
      )
    )
      return;
    onBack(rect);
  }
  function beginFormEdit(element: Element) {
    if (!cloud?.isHost || !cloud.active || formDraft) return;
    if (element.worksheet?.deckId === cloud.active.id) {
      const sheet = worksheets.sheets.find(
        (item) => item.id === element.worksheet!.worksheetId,
      );
      if (!sheet) {
        setFormError("ワークシートを読み込んでから編集してください。");
        return;
      }
      const value = {
        title: sheet.title,
        description: sheet.description,
        fontSize: sheet.fontSize,
        modalLayout: sheet.modalLayout,
        fields: sheet.fields,
        sections: sheet.sections,
      };
      setFormDraft({
        elementId: element.id,
        deckId: cloud.active.id,
        id: sheet.id,
        kind: "worksheet",
        expected: structuredClone(value),
        value: structuredClone(value),
      });
    } else if (element.survey?.deckId === cloud.active.id) {
      const survey = surveyContext.surveys.find(
        (item) => item.id === element.survey!.surveyId,
      );
      if (!survey) {
        setFormError("アンケートを読み込んでから編集してください。");
        return;
      }
      const value = {
        question: survey.question,
        kind: survey.kind,
        options: survey.options,
      };
      setFormDraft({
        elementId: element.id,
        deckId: cloud.active.id,
        id: survey.id,
        kind: "survey",
        expected: structuredClone(value),
        value: structuredClone(value),
      });
    }
    setFormError("");
  }
  async function saveFormEdit() {
    const draft = formDraft;
    if (
      !draft ||
      formSaving ||
      !editable ||
      !cloud?.isHost ||
      cloud.active?.id !== draft.deckId
    )
      return;
    setFormSaving(true);
    setFormError("");
    try {
      if (draft.kind === "worksheet") {
        const result = await api<{ worksheets: WorksheetView[] }>(
          `/api/decks/${draft.deckId}/worksheets/${draft.id}/edit`,
          {
            method: "POST",
            body: JSON.stringify({
              expected: draft.expected,
              definition: draft.value,
            }),
          },
        );
        const saved = result.worksheets.find((item) => item.id === draft.id);
        if (!saved) throw Error("保存後のワークシートを確認できませんでした。");
        worksheets.update(result.worksheets);
        const value = {
          title: saved.title,
          description: saved.description,
          fontSize: saved.fontSize,
          modalLayout: saved.modalLayout,
          fields: saved.fields,
          sections: saved.sections,
        };
        if (!onFormSaved({ ...draft, value }))
          setFormError(
            "フォームの内容は保存されましたが、スライドのプレビュー更新を確認できませんでした。",
          );
      } else {
        const result = await api<{ surveys: SurveyView[] }>(
          `/api/decks/${draft.deckId}/surveys/${draft.id}/edit`,
          {
            method: "POST",
            body: JSON.stringify({
              expected: draft.expected,
              question: draft.value.question,
              options: draft.value.options,
            }),
          },
        );
        const saved = result.surveys.find((item) => item.id === draft.id);
        if (!saved) throw Error("保存後のアンケートを確認できませんでした。");
        surveyContext.onUpdated(
          result.surveys,
          draft.deckId,
          surveyContext.userId,
        );
        const value = {
          question: saved.question,
          kind: saved.kind,
          options: saved.options,
        };
        if (!onFormSaved({ ...draft, value }))
          setFormError(
            "フォームの内容は保存されましたが、スライドのプレビュー更新を確認できませんでした。",
          );
      }
      setFormDraft(undefined);
    } catch (error) {
      setFormError((error as Error).message);
    } finally {
      setFormSaving(false);
    }
  }
  const [textController, setTextController] = useState<TextController>();
  const [cellSelection, setCellSelection] = useState<CellSelection>();
  const [cellRangeMode, setCellRangeMode] = useState(false);
  const [tableMessage, setTableMessage] = useState("");
  useEffect(() => {
    setCellSelection((previous) =>
      previous?.id === selected ? previous : undefined,
    );
    setCellRangeMode(false);
  }, [slide.id, selected]);
  const [noteRequest, setNoteRequest] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const [multiMode, setMultiMode] = useState(false);
  useEffect(() => setMultiMode(false), [slide.id]);
  const [gestureEpoch, setGestureEpoch] = useState(0);
  // 開いたスライドは裏で生かし続け、別のページへ移って戻っても
  // 埋め込みアプリの入力や作業の続きが残るようにする（最近開いた
  // 8枚まで。古いものから破棄する）。全体マップへ戻ると破棄される。
  const [visitedIds, setVisitedIds] = useState<string[]>(() => [slide.id]);
  const lastVisitRef = useRef<Map<string, number>>(
    new Map([[slide.id, Date.now()]]),
  );
  useEffect(() => {
    lastVisitRef.current.set(slide.id, Date.now());
    setVisitedIds((prev) => {
      // 並び順は変えない。重ねた要素の DOM を動かすと、中のアプリが
      // 読み込み直されて状態が消えてしまうため。
      if (prev.includes(slide.id)) return prev;
      const next = [...prev, slide.id];
      if (next.length <= 8) return next;
      const evict = next
        .filter((id) => id !== slide.id)
        .sort(
          (a, b) =>
            (lastVisitRef.current.get(a) ?? 0) -
            (lastVisitRef.current.get(b) ?? 0),
        )[0];
      return next.filter((id) => id !== evict);
    });
  }, [slide.id]);
  const visitedSlides = visitedIds
    .map((id) =>
      id === slide.id
        ? slide
        : navigationDeck.slides.find((s) => s.id === id),
    )
    .filter((s): s is Slide => !!s);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const focused = railCollapsed && inspectorCollapsed;
  const fitZoom = useFitCanvas(
    workspaceRef,
    (focused ? 48 : 85) + (notesOpen ? 190 : 0),
    focused ? 16 : 48,
  );
  // K7: the teacher can magnify the canvas on top of the fit size; the
  // fit keeps tracking the workspace underneath the chosen factor.
  const [zoomFactor, setZoomFactor] = useState(1);
  const zoom = fitZoom * zoomFactor;
  const assignees = thumbnailAccountNames(
    slide,
    cloud?.accountLabels,
    deck,
  ).join("・");
  const resolvedElements = resolveConnections(slide.elements);
  const element = resolvedElements.find((e) => e.id === selected);
  // Host-only: the selected form object's definition is edited directly in
  // the right sidebar, without the form dialog's drill-down path.
  const activeDeckId = cloud?.active?.id;
  const responseBinding = element?.responseField;
  const sidebarSheetId =
    element?.worksheet && element.worksheet.deckId === activeDeckId
      ? element.worksheet.worksheetId
      : responseBinding?.source === "worksheet" &&
          responseBinding.deckId === activeDeckId
        ? responseBinding.worksheetId
        : undefined;
  const sidebarSurveyId =
    element?.survey && element.survey.deckId === activeDeckId
      ? element.survey.surveyId
      : responseBinding?.source === "survey" &&
          responseBinding.deckId === activeDeckId
        ? responseBinding.surveyId
        : undefined;
  const sidebarSheet =
    cloud?.isHost && activeDeckId
      ? worksheets.sheets.find((s) => s.id === sidebarSheetId)
      : undefined;
  const sidebarSurvey =
    cloud?.isHost && activeDeckId
      ? surveyContext.surveys.find((s) => s.id === sidebarSurveyId)
      : undefined;
  const [inkSelection, setInkSelection] = useState<{
    id: string;
    index: number;
  }>();
  const inkIndex =
    inkSelection?.id === element?.id ? inkSelection?.index : undefined;
  useEffect(
    () => setInkSelection(undefined),
    [selected, element?.drawing?.length],
  );
  const selectInk = (index?: number) =>
    setInkSelection(
      index === undefined || !element ? undefined : { id: element.id, index },
    );
  const chosen = resolvedElements.filter((e) => selectedIds.includes(e.id));
  useEffect(() => {
    if (
      !editable ||
      !cellRangeMode ||
      element?.type !== "table" ||
      cellSelection?.id !== element.id ||
      !cellSelection.keys.length
    )
      return;
    const table = element.table!,
      keys = cellSelection.keys.filter((k) => k in table.cells);
    if (!keys.length) return;
    const inSetting = (target: EventTarget | null) =>
      !!cloud?.panel ||
      !!document.querySelector('[aria-modal="true"], [role="menu"]') ||
      (target instanceof HTMLElement &&
        !!target.closest(
          "input,textarea,select,[contenteditable],[role=dialog],.inspector",
        ) &&
        !target.closest(".slide-table"));
    const clear = (event: KeyboardEvent) => {
      if (document.documentElement.dataset.hostFollow === "active") return;
      if (
        !["Delete", "Backspace"].includes(event.key) ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        inSetting(event.target)
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      updateElement({
        table: {
          ...table,
          cells: {
            ...table.cells,
            ...Object.fromEntries(keys.map((k) => [k, ""])),
          },
        },
      });
      setTableMessage("");
    };
    const paste = (event: ClipboardEvent) => {
      if (document.documentElement.dataset.hostFollow === "active") return;
      if (inSetting(event.target)) return;
      const text = event.clipboardData?.getData("text/plain");
      if (
        text === undefined ||
        (!text &&
          Array.from(event.clipboardData?.items ?? []).some((i) =>
            i.type.startsWith("image/"),
          ))
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        if (!text.includes("\t") && !text.includes("\n")) {
          if (text.length > MAX_CELL_TEXT)
            throw new Error("セルの文字は2000文字まで貼り付けできます。");
          updateElement({
            table: {
              ...table,
              cells: {
                ...table.cells,
                ...Object.fromEntries(keys.map((k) => [k, text])),
              },
            },
          });
        } else {
          const result = pasteTable(table, keys[0], text, uid);
          updateElement({ table: result.table });
          setCellSelection({ id: element.id, keys: result.keys });
        }
        setTableMessage("");
      } catch (error) {
        setTableMessage(
          error instanceof Error ? error.message : "貼り付けできませんでした。",
        );
      }
    };
    window.addEventListener("keydown", clear, true);
    window.addEventListener("paste", paste, true);
    return () => {
      window.removeEventListener("keydown", clear, true);
      window.removeEventListener("paste", paste, true);
    };
  }, [editable, cellRangeMode, element, cellSelection, updateElement]);

  function updateTextBase(patch: Partial<Element>) {
    if (!element?.richText) return updateElement(patch);
    const richText = element.richText.flatMap((op) =>
      op.insert.split("\n").flatMap((text, i, all) => {
        const attrs = { ...op.attributes };
        if (patch.bold !== undefined) {
          if (patch.bold) attrs.bold = true;
          else delete attrs.bold;
        }
        if (patch.fontSize !== undefined)
          attrs.size = `${Math.round(patch.fontSize)}px`;
        if (patch.color !== undefined) attrs.color = patch.color;
        if ("highlight" in patch) {
          if (patch.highlight) attrs.background = patch.highlight;
          else delete attrs.background;
        }
        const block = { ...attrs };
        if (patch.textAlign !== undefined) {
          if (patch.textAlign === "left") delete block.align;
          else block.align = patch.textAlign;
        }
        if (patch.bullets !== undefined) {
          if (patch.bullets) block.list = "bullet";
          else delete block.list;
        }
        // Preserve line attributes only on newline ops.
        delete attrs.align;
        delete attrs.list;
        delete attrs.lineheight;
        return [
          ...(text
            ? [
                {
                  insert: text,
                  ...(Object.keys(attrs).length ? { attributes: attrs } : {}),
                },
              ]
            : []),
          ...(i < all.length - 1
            ? [
                {
                  insert: "\n",
                  ...(Object.keys(block).length ? { attributes: block } : {}),
                },
              ]
            : []),
        ];
      }),
    );
    updateElement({ ...patch, richText });
  }

  function panelToggle(side: "rail" | "inspector") {
    const collapsed = side === "rail" ? railCollapsed : inspectorCollapsed;
    const name = side === "rail" ? "サムネイルバー" : "右のサイドバー";
    const Icon =
      side === "rail"
        ? collapsed
          ? PanelLeftOpen
          : PanelLeftClose
        : collapsed
          ? PanelRightOpen
          : PanelRightClose;
    return (
      <button
        className="sidebar-toggle"
        aria-label={`${name}を${collapsed ? "表示" : "たたむ"}`}
        title={`${name}を${collapsed ? "表示" : "たたむ"}`}
        aria-expanded={!collapsed}
        aria-controls={
          side === "rail" ? "editor-thumbnails" : "editor-inspector"
        }
        onClick={() => {
          (side === "rail" ? onToggleRail : onToggleInspector)();
          requestAnimationFrame(() =>
            document
              .querySelector<HTMLButtonElement>(
                `.editor-main button[aria-label="${name}を${collapsed ? "たたむ" : "表示"}"]`,
              )
              ?.focus({ preventScroll: true }),
          );
        }}
      >
        <Icon size={18} />
        {collapsed && <span>{side === "rail" ? "ページ一覧" : "設定"}</span>}
      </button>
    );
  }

  const hasPrelude = Boolean(
    editable &&
      (element?.responseField ||
        (!formDraft && sidebarSheet) ||
        (!formDraft && sidebarSurvey) ||
        element?.embed),
  );
  const preludeLabel =
    !formDraft && (sidebarSheet || sidebarSurvey)
      ? "フォームの設定"
      : element?.embed
        ? "埋め込みの設定"
        : "回答欄の設定";
  // Selecting another element starts on its dedicated editor again; the
  // user's choice holds for as long as the same element stays selected.
  const inspectorPaneKey = element ? `${slide.id}:${element.id}` : "";
  if (inspectorPane.key !== inspectorPaneKey)
    setInspectorPane({ key: inspectorPaneKey, pane: "prelude" });
  const showPrelude = hasPrelude && inspectorPane.pane === "prelude";
  const inspectorPanes = [
    { key: "prelude", name: preludeLabel },
    { key: "element", name: "要素の設定" },
  ] as const;

  return (
    <main
      className="editor-main"
      data-inspector-collapsed={inspectorCollapsed}
      data-focused={focused}
    >
      <ToolbarScroller label="編集ツールバー">
        {(toolbarRef) => (
          <div
            className="editor-toolbar"
            ref={toolbarRef as React.RefObject<HTMLDivElement | null>}
          >
            <button
              className="quiet back-map"
              aria-label="全体マップへ"
              onClick={() => leaveEditor()}
            >
              <ArrowLeft size={17} />
              <span className="back-map-full">全体マップへ</span>
              <span className="back-map-short" aria-hidden="true">
                マップ
              </span>
            </button>
            {historyActions}
            <span className="small-divider" aria-hidden="true" />
            <button
              className="tool-button"
              disabled={!editable}
              onClick={() => addElement("text")}
            >
              <Type size={20} />
              文字
            </button>
            <button
              className="tool-button"
              disabled={!editable}
              onClick={onImagePicker}
            >
              <ImagePlus size={20} />
              画像
            </button>
            <TableInsert disabled={!editable} onInsert={addTable} />
            <ShapePalette disabled={!editable} onAdd={addElement} />
            <ResponseFieldLauncher
              key={`${cloud?.active?.id}:${slide.id}`}
              disabled={!!cloud?.viewingRevoked || !!cloud?.recoveryOnly}
            />
            <span className="small-divider" aria-hidden="true" />
            {cloud && (
              <button
                className="tool-button"
                aria-label="付箋を追加"
                title={
                  cloud.access.comment
                    ? "付箋を追加して、そのまま入力"
                    : "コメントの投稿は許可されていません。"
                }
                disabled={!cloud.access.comment}
                onClick={() => setNoteRequest((n) => n + 1)}
              >
                <StickyNote size={20} />
                付箋
              </button>
            )}
            <button
              className="tool-button"
              disabled={!editable}
              onClick={() =>
                onInsertStructure([
                  {
                    id: crypto.randomUUID(),
                    type: "image",
                    src: emptyInkImage,
                    drawing: [],
                    x: 100,
                    y: 100,
                    w: 480,
                    h: 270,
                    stroke: "#173d38",
                    strokeWidth: 5,
                  },
                ])
              }
            >
              <Pencil size={20} aria-hidden="true" />
              手描き
            </button>
            <LinePalette disabled={!editable} onAdd={addElement} />
            <StructureInsert
              disabled={!editable}
              onInsert={onInsertStructure}
            />
            <span className="small-divider" aria-hidden="true" />
            <button
              className="tool-button touch-multiselect"
              aria-label="まとめて選択"
              aria-pressed={multiMode}
              disabled={!editable}
              onClick={() => setMultiMode(!multiMode)}
            >
              <span aria-hidden="true">▧</span>{" "}
              {multiMode ? "選択を完了" : "まとめて選択"}
            </button>
            <button
              className="tool-button"
              aria-label="スピーカーノート"
              aria-expanded={notesOpen}
              aria-controls="speaker-notes-editor"
              onClick={() => setNotesOpen((v) => !v)}
            >
              <NotebookPen size={18} />
              ノート
            </button>
            <div
              className="editor-panel-toggles"
              role="group"
              aria-label="編集画面の表示"
            >
              <Palette
                label="表示の設定"
                text="移動設定"
                icon={<PanelRightOpen size={18} />}
                disabled={false}
                heading="ページ移動の設定"
              >
                {() => (
                  <div className="editor-view-settings">
                    <p>ページの内容ではなく、行ごとの移動方法の設定です。</p>
                    <button
                      className="tool-button row-link-toggle"
                      role="switch"
                      aria-label="縦の連動"
                      aria-checked={!!deck.linkedRows}
                      title={
                        deck.linkedRows
                          ? "すべての話題で、同じ列のページをそろえて表示しています"
                          : "話題ごとに表示するページを選べます"
                      }
                      onClick={onToggleLinkedRows}
                    >
                      <Link2 size={17} />
                      縦の連動 <span>{deck.linkedRows ? "オン" : "オフ"}</span>
                    </button>

                    <p>
                      {cloud?.active
                        ? "この端末の表示設定として保存されます。ほかの参加者の表示は変わりません。"
                        : "この作品の表示設定として保存されます。"}
                    </p>
                    <p>
                      オン：すべての話題で、同じ列のページをそろえて表示します。
                      <br />
                      オフ：話題ごとに表示するページを選べます。
                    </p>
                  </div>
                )}
              </Palette>
            </div>
            {filterAvailable && (
              <button
                className="tool-button editor-filter-toggle"
                aria-label="編集画面にもフィルタを適用"
                aria-pressed={filtered}
                title={
                  filtered
                    ? `${navigationDeck.slides.length}ページに絞り込み中（押すと解除）`
                    : "押すと選択したページだけを編集"
                }
                onClick={onToggleFilter}
              >
                <Filter size={18} />
                <span>編集も絞り込み</span>
              </button>
            )}
            {helpActions}
          </div>
        )}
      </ToolbarScroller>
      {formDraft && (
        <div
          className="form-edit-bar"
          role="region"
          aria-label="フォームの文章を編集中"
        >
          <span>
            スライド上の文章を編集し、保存してください。変更は同じフォームのすべての配置と集計に反映されます。
          </span>
          <button
            className="button primary"
            disabled={
              formSaving ||
              !editable ||
              !cloud?.isHost ||
              cloud.active?.id !== formDraft.deckId
            }
            onClick={() => void saveFormEdit()}
          >
            {formSaving ? "保存中…" : "文章の変更を保存"}
          </button>
          <button
            className="button outline"
            disabled={formSaving}
            onClick={() => {
              if (
                JSON.stringify(formDraft.value) !==
                  JSON.stringify(formDraft.expected) &&
                !window.confirm("編集した文章を破棄しますか？")
              )
                return;
              setFormDraft(undefined);
              setFormError("");
            }}
          >
            編集を取り消す
          </button>
        </div>
      )}
      {formError && (
        <p className="form-edit-error" role="alert">
          {formError}
        </p>
      )}
      <div
        className="editor-layout"
        data-rail-collapsed={railCollapsed}
        data-inspector-collapsed={inspectorCollapsed}
      >
        {railCollapsed ? (
          <aside
            className="collapsed-sidebar collapsed-rail"
            id="editor-thumbnails"
          >
            {panelToggle("rail")}
          </aside>
        ) : (
          <SlideRail
            headerAction={panelToggle("rail")}
            pageAddition={pageAddition}
            numbers={railNumbers}
            footerLabel={(page) =>
              thumbnailLabel(page, cloud?.accountLabels, deck)
            }
            footerEditable={(page) => cloud?.canEdit(page) ?? true}
            onFooterChange={onFooterChange}
            onToggleNumbers={onToggleRailNumbers}
            scale={railScale}
            onScale={onRailScale}
            deck={navigationDeck}
            filtered={filtered}
            slide={slide}
            onSelectSlide={onSelectSlide}
            onInsert={onInsert}
            onCreate={onCreate}
            onMove={onMove}
            onNavigate={onNavigate}
            onOpenMenu={onOpenMenu}
            menuOpen={menuOpen}
          />
        )}
        <div
          className={`editor-workspace ${zoomFactor !== 1 ? "zoomed" : ""}`}
          ref={workspaceRef}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) onFileDrop(e.dataTransfer.files[0]);
          }}
        >
          <div className="canvas-title">
            <PageScopeSummary scope={scope} />
            <input
              aria-label="ページの名前"
              readOnly={!editable}
              maxLength={200}
              value={slide.title}
              onChange={(e) => updateSlide({ title: e.target.value })}
            />
            {assignees && (
              <span
                className="canvas-assignees"
                role="group"
                aria-label="このスライドの共有者"
                title={`共有：${assignees}`}
              >
                <Users size={16} aria-hidden="true" />
                <span>共有：{assignees}</span>
              </span>
            )}
            <span className="object-selection-status" role="status">
              {multiMode
                ? "タップで選択を追加・解除"
                : chosen.length > 1
                  ? `${chosen.length}個を選択中 · 枠でまとめて移動`
                  : ""}
              {(multiMode || chosen.length > 1) && (
                <button
                  className="quiet"
                  onClick={() => {
                    setSelected();
                    setMultiMode(false);
                  }}
                >
                  選択を解除
                </button>
              )}
            </span>
            {isSlideHidden(deck, slide) && (
              <span className="student-hidden-chip" role="status">
                <EyeOff size={13} />
                {slide.hidden ? "生徒に非表示中" : "この段は生徒に非表示中"}
              </span>
            )}
            <span className="canvas-zoom-controls">
              <button
                type="button"
                aria-label="縮小"
                title="縮小"
                disabled={zoomFactor <= ZOOM_RUNGS[0]}
                onClick={() =>
                  setZoomFactor(
                    (f) =>
                      [...ZOOM_RUNGS].reverse().find((r) => r < f - 0.001) ??
                      ZOOM_RUNGS[0],
                  )
                }
              >
                <Minus size={14} aria-hidden="true" />
              </button>
              <span className="canvas-zoom-value">
                {Math.round(zoomFactor * 100)}%
              </span>
              <button
                type="button"
                aria-label="拡大"
                title="拡大"
                disabled={zoomFactor >= ZOOM_RUNGS[ZOOM_RUNGS.length - 1]}
                onClick={() =>
                  setZoomFactor(
                    (f) =>
                      ZOOM_RUNGS.find((r) => r > f + 0.001) ??
                      ZOOM_RUNGS[ZOOM_RUNGS.length - 1],
                  )
                }
              >
                <Plus size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="canvas-zoom-reset"
                disabled={zoomFactor === 1}
                onClick={() => setZoomFactor(1)}
              >
                全体に戻る
              </button>
            </span>
            <span className="canvas-page-position">
              {slide.y + 1}.{slide.x + 1} / 16:9
            </span>
          </div>
          <EditorPager
            deck={navigationDeck}
            slide={slide}
            zoom={zoom}
            onNavigate={onNavigate}
            onMap={leaveEditor}
            onPinchStart={() => setGestureEpoch((epoch) => epoch + 1)}
            surface={workspaceRef}
          >
            <div className="editor-slide-stack">
              {visitedSlides.map((s) =>
                s.id === slide.id ? (
                  <div key={s.id} className="editor-slide-layer is-current">
                    <Canvas
                      surveyInteractive
                      embedsActive
                      formDraft={
                        editable &&
                        cloud?.isHost &&
                        cloud.active?.id === formDraft?.deckId
                          ? formDraft
                          : undefined
                      }
                      onFormDraftChange={
                        formSaving ? undefined : setFormDraft
                      }
                      slide={slide}
                      zoom={zoom}
                      editable={editable}
                      selected={selected}
                      selectedIds={selectedIds}
                      selectMultiple={multiMode}
                      onSelect={setSelected}
                      onSelectMany={setSelectedMany}
                      selectedInkIndex={inkIndex}
                      onSelectInk={selectInk}
                      onOpenLink={onOpenLink}
                      onDragExitToMap={onDragExitToMap}
                      touchNavigation
                      gestureEpoch={gestureEpoch}
                      onTextController={setTextController}
                      onUndo={onUndo}
                      onRedo={onRedo}
                      cellSelection={cellSelection}
                      onCellSelection={setCellSelection}
                      cellRangeMode={cellRangeMode}
                      onCropModeChange={setImageCropping}
                      onChangeMany={(values) =>
                        updateSlide({
                          elements: slide.elements.map(
                            (e) => values.find((v) => v.id === e.id) ?? e,
                          ),
                        })
                      }
                      onChange={(e) =>
                        updateSlide({
                          elements: slide.elements.map((original) =>
                            original.id === e.id ? e : original,
                          ),
                        })
                      }
                    />
                  </div>
                ) : (
                  <div
                    key={s.id}
                    className="editor-slide-layer"
                    aria-hidden="true"
                    inert
                  >
                    <Canvas
                      surveyInteractive
                      embedsActive={false}
                      slide={s}
                      zoom={zoom}
                      onOpenLink={onOpenLink}
                    />
                  </div>
                ),
              )}
            </div>
            {cloud && (
              <SlideComments
                key={`${cloud.active?.id}:${slide.id}`}
                cloud={cloud}
                slide={slide}
                addRequest={noteRequest}
              />
            )}
          </EditorPager>
          {notesOpen && (
            <section className="speaker-notes-editor" id="speaker-notes-editor">
              <div>
                <label htmlFor="speaker-notes-input">スピーカーノート</label>
                <button
                  className="quiet"
                  aria-label="スピーカーノートを閉じる"
                  onClick={() => setNotesOpen(false)}
                >
                  閉じる
                </button>
              </div>
              <textarea
                key={slide.id}
                id="speaker-notes-input"
                aria-label="このスライドのスピーカーノート"
                placeholder="発表で話すことや補足を書きます"
                readOnly={!editable}
                maxLength={10000}
                value={slide.speakerNotes ?? ""}
                onChange={(event) =>
                  updateSlide({ speakerNotes: event.target.value })
                }
              />
              <small>
                ノートは作品と一緒に保存・共有されます。発表スライド本体には表示しません。{" "}
                {(slide.speakerNotes ?? "").length}/10000
              </small>
            </section>
          )}
          <div className="canvas-hint">
            <span className="object-selection-hint">
              空白からドラッグで範囲選択 · Shift/Ctrl＋クリックで追加
            </span>
            <span className="touch-canvas-hint">
              {element
                ? "文字はタップで入力 · 選択枠の辺・四隅でサイズ変更 · Alt＋枠で移動"
                : "ページ移動：どこでも1本指でスワイプ · タッチパッドは2本指"}
            </span>
          </div>
        </div>
        {inspectorCollapsed ? (
          <aside
            className="collapsed-sidebar collapsed-inspector"
            id="editor-inspector"
          >
            {panelToggle("inspector")}
          </aside>
        ) : (
          <aside
            className="inspector"
            id="editor-inspector"
            ref={inspectorRef}
            style={
              {
                "--inspector-scale": displayedInspectorScale / 100,
              } as React.CSSProperties
            }
            data-resizing={inspectorDraft !== undefined}
          >
            <div
              className="inspector-resize-handle"
              role="separator"
              tabIndex={0}
              aria-label="設定バーの幅"
              aria-orientation="vertical"
              aria-controls="editor-inspector"
              aria-valuemin={MIN_INSPECTOR_SCALE}
              aria-valuemax={MAX_INSPECTOR_SCALE}
              aria-valuenow={displayedInspectorScale}
              aria-valuetext={`${displayedInspectorScale}%`}
              title={`幅 ${displayedInspectorScale}%：ドラッグで変更・ダブルクリックで${DEFAULT_INSPECTOR_SCALE}%に戻す`}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                event.preventDefault();
                event.stopPropagation();
                event.currentTarget.focus({ preventScroll: true });
                inspectorResize.current = {
                  id: event.pointerId,
                  x: event.clientX,
                  scale: inspectorScale,
                  baseWidth:
                    inspectorRef.current!.getBoundingClientRect().width /
                    (inspectorScale / 100),
                  next: inspectorScale,
                };
                setInspectorDraft(inspectorScale);
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const drag = inspectorResize.current;
                if (!drag || event.pointerId !== drag.id) return;
                drag.next = clampInspectorScale(
                  drag.scale +
                    ((drag.x - event.clientX) / drag.baseWidth) * 100,
                );
                setInspectorDraft(drag.next);
              }}
              onPointerUp={finishInspectorResize}
              onPointerCancel={(event) => finishInspectorResize(event, true)}
              onLostPointerCapture={(event) => finishInspectorResize(event)}
              onDoubleClick={() => onInspectorScale(DEFAULT_INSPECTOR_SCALE)}
              onKeyDown={(event) => {
                const next =
                  event.key === "ArrowLeft"
                    ? displayedInspectorScale + 5
                    : event.key === "ArrowRight"
                      ? displayedInspectorScale - 5
                      : event.key === "Home"
                        ? MIN_INSPECTOR_SCALE
                        : event.key === "End"
                          ? MAX_INSPECTOR_SCALE
                          : undefined;
                if (next === undefined) return;
                event.preventDefault();
                event.stopPropagation();
                onInspectorScale(clampInspectorScale(next));
              }}
            />
            <div className="inspector-topbar">
              {panelToggle("inspector")}
              <span>設定</span>
            </div>
            {hasPrelude && (
              <div
                role="tablist"
                aria-label="設定の切り替え"
                className="inspector-pane-tabs"
              >
                {inspectorPanes.map((pane, i) => (
                  <button
                    key={pane.key}
                    type="button"
                    role="tab"
                    id={`${inspectorPaneId}-${pane.key}-tab`}
                    aria-controls={`${inspectorPaneId}-${pane.key}`}
                    aria-selected={inspectorPane.pane === pane.key}
                    tabIndex={inspectorPane.pane === pane.key ? 0 : -1}
                    onClick={() =>
                      setInspectorPane({
                        key: inspectorPaneKey,
                        pane: pane.key,
                      })
                    }
                    onKeyDown={(event) => {
                      const next =
                        event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? 1
                            : event.key === "ArrowLeft" ||
                                event.key === "ArrowRight"
                              ? 1 - i
                              : undefined;
                      if (next === undefined) return;
                      event.preventDefault();
                      setInspectorPane({
                        key: inspectorPaneKey,
                        pane: inspectorPanes[next].key,
                      });
                      (
                        event.currentTarget.parentElement!.children[
                          next
                        ] as HTMLElement
                      ).focus();
                    }}
                  >
                    {pane.name}
                  </button>
                ))}
              </div>
            )}
            {/* Both panes stay mounted: unsaved form edits survive switching. */}
            <div
              className="inspector-prelude"
              id={`${inspectorPaneId}-prelude`}
              role={hasPrelude ? "tabpanel" : undefined}
              aria-labelledby={
                hasPrelude ? `${inspectorPaneId}-prelude-tab` : undefined
              }
              hidden={!showPrelude}
            >
              {editable && element?.responseField && (
                <ResponseFieldAppearance
                  element={element}
                  onPlace={onInsertStructure}
                  onChange={(patch) => updateElement(patch)}
                />
              )}
              {editable && !formDraft && sidebarSheet && (
                <WorksheetSidebarEditor
                  key={`${element!.id}:${sidebarSheet.id}`}
                  sheet={sidebarSheet}
                  deckId={cloud!.active!.id}
                  elementId={element!.id}
                  fieldId={
                    element!.responseField?.source === "worksheet"
                      ? element!.responseField.field.id
                      : undefined
                  }
                  onFormSaved={onFormSaved}
                />
              )}
              {editable && !formDraft && sidebarSurvey && (
                <SurveySidebarEditor
                  key={`${element!.id}:${sidebarSurvey.id}`}
                  survey={sidebarSurvey}
                  deckId={cloud!.active!.id}
                  elementId={element!.id}
                  onFormSaved={onFormSaved}
                />
              )}
              {editable && element?.embed && (
                <EmbedSidebarEditor
                  key={element.id}
                  element={element}
                  onChange={(patch) => updateElement(patch)}
                />
              )}
            </div>
            <div
              className="inspector-element-pane"
              id={`${inspectorPaneId}-element`}
              role={hasPrelude ? "tabpanel" : undefined}
              aria-labelledby={
                hasPrelude ? `${inspectorPaneId}-element-tab` : undefined
              }
              hidden={showPrelude}
            >
            <EditorInspector
              pageKey={`${cloud?.active?.id ?? "local"}:${slide.id}`}
              pageElements={slide.elements}
              cellSelection={cellSelection}
              element={element}
              count={chosen.length}
              disabled={!editable}
              onDuplicate={onDuplicate}
              onCopy={onCopy}
              onPaste={onPaste}
              canPaste={canPaste}
              onDelete={onDeleteSelection}
              onSectionChange={(section) => {
                if (section !== "appearance") setCellRangeMode(false);
              }}
              group={
                chosen.length > 0 ? (
                  <GroupControls
                    elements={chosen}
                    onGroup={onGroup}
                    onUngroup={onUngroup}
                    onSelectGroup={onSelectGroup}
                  />
                ) : null
              }
              appearance={
                !element ? (
                  <>
                    <label>
                      背景の色
                      <input
                        type="color"
                        aria-label="背景の色"
                        value={slide.background}
                        onChange={(e) =>
                          updateSlide({ background: e.target.value })
                        }
                      />
                    </label>
                    <div className="swatches">
                      {colors.map((color) => (
                        <button
                          key={color}
                          style={{ background: color }}
                          aria-label={`背景を${color}に変更`}
                          onClick={() => updateSlide({ background: color })}
                        />
                      ))}
                    </div>
                    <BackgroundImageControls
                      image={slide.backgroundImage}
                      disabled={!editable || !onBackgroundImage}
                      onChoose={(file) => onBackgroundImage?.(file)}
                      onChange={(backgroundImage) =>
                        updateSlide({ backgroundImage })
                      }
                    />
                    <p className="inspector-note">
                      キャンバスの中の文字や図形をタップすると、色や大きさを変えられます。
                    </p>
                  </>
                ) : element.survey || element.worksheet ? (
                  <section
                    className="form-appearance"
                    aria-label="フォームの編集"
                  >
                    <label>
                      文字の大きさ
                      <input
                        aria-label="フォームの文字の大きさ"
                        type="number"
                        min={12}
                        max={60}
                        value={
                          element.formFontSize ??
                          (element.worksheet
                            ? (element.worksheet.fontSize ?? 18)
                            : 20)
                        }
                        onChange={(event) =>
                          updateElement({
                            formFontSize: Math.max(
                              12,
                              Math.min(60, Number(event.target.value) || 12),
                            ),
                          })
                        }
                      />
                    </label>
                    <button
                      className="button outline"
                      disabled={
                        !cloud?.isHost ||
                        !cloud.active ||
                        !!formDraft ||
                        (element.worksheet?.deckId ??
                          element.survey?.deckId) !== cloud.active.id
                      }
                      onClick={() => beginFormEdit(element)}
                    >
                      スライド上で文章を編集
                    </button>
                    <p className="inspector-note">
                      タイトル・質問・項目名・選択肢をスライド上で編集できます。文章の変更は同じフォームを使うすべてのスライドと集計に反映されます。
                    </p>
                    {element.worksheet && (
                      <>
                        <button
                          className="button outline"
                          disabled={
                            !editable ||
                            !worksheets.enabled ||
                            separatingWorksheet ||
                            !!formDraft ||
                            element.worksheet.deckId !== worksheets.deckId
                          }
                          onClick={() => void separateCurrentWorksheet(element)}
                        >
                          {separatingWorksheet
                            ? "準備中…"
                            : "入力欄を個別に配置"}
                        </button>
                        <p className="inspector-note">
                          ワークシートを入力欄ごとの部品に分け、マウスで自由に配置できます。元の回答は引き継がれます。タイトルと説明も別の文字部品になります。
                        </p>
                      </>
                    )}
                  </section>
                ) : (
                  <>
                    {element.type === "shape" && element.text === undefined && (
                      <button
                        className="wide-button"
                        onClick={() =>
                          updateElement({
                            text: "ここにことばを入力",
                            fontSize: 24,
                            color: "#173d38",
                            textAlign: "center",
                            verticalAlign: "middle",
                          })
                        }
                      >
                        図形に文字を入れる
                      </button>
                    )}
                    {element.drawing && (
                      <InkControls
                        element={element}
                        selectedIndex={inkIndex}
                        onSelect={selectInk}
                        onChange={updateElement}
                      />
                    )}
                    {(element.type === "text" ||
                      (element.type === "shape" &&
                        element.text !== undefined)) && (
                      <>
                        {textController?.id === element.id && (
                          <TextSelectionControls control={textController} />
                        )}
                        <details className="whole-text-settings" open>
                          <summary>ボックス全体の基本書式</summary>
                          <p className="inspector-note inline-edit-note">
                            文字の内容はキャンバス内で直接入力できます。文字の枠をクリックして編集します。
                          </p>
                          <label>
                            文字の大きさ
                            <input
                              aria-label="文字の大きさ"
                              type="number"
                              min={12}
                              max={120}
                              value={element.fontSize}
                              onChange={(e) =>
                                updateTextBase({
                                  fontSize: Math.max(
                                    12,
                                    Math.min(120, Number(e.target.value) || 12),
                                  ),
                                })
                              }
                            />
                          </label>
                          {element.type === "text" && (
                            <label>
                              文字の方向
                              <select
                                aria-label="文字の方向"
                                value={element.writingMode ?? "horizontal-tb"}
                                onChange={(event) =>
                                  updateTextBase({
                                    writingMode: event.target.value as
                                      "horizontal-tb" | "vertical-rl",
                                  })
                                }
                              >
                                <option value="horizontal-tb">横書き</option>
                                <option value="vertical-rl">縦書き</option>
                              </select>
                            </label>
                          )}
                          <div className="format-buttons">
                            <button
                              aria-pressed={!!element.bold}
                              onClick={() =>
                                updateTextBase({ bold: !element.bold })
                              }
                            >
                              <b>B</b> 太字
                            </button>
                            <button
                              aria-pressed={!!element.bullets}
                              onClick={() =>
                                updateTextBase({ bullets: !element.bullets })
                              }
                            >
                              ☷ 箇条書き
                            </button>
                          </div>
                          <div className="text-alignment-controls">
                            <div role="group" aria-label="文字の左右の位置">
                              <span>左右の位置</span>
                              <div className="text-alignment-buttons">
                                {(
                                  [
                                    ["left", "左揃え", AlignLeft],
                                    ["center", "中央揃え", AlignCenter],
                                    ["right", "右揃え", AlignRight],
                                  ] as const
                                ).map(([value, label, Icon]) => (
                                  <button
                                    key={value}
                                    aria-label={`文字を${label}`}
                                    aria-pressed={
                                      (element.textAlign ?? "left") === value
                                    }
                                    title={label}
                                    onClick={() =>
                                      updateTextBase({ textAlign: value })
                                    }
                                  >
                                    <Icon size={17} />
                                    <span>{label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div role="group" aria-label="文字の上下の位置">
                              <span>上下の位置</span>
                              <div className="text-alignment-buttons">
                                {(
                                  [
                                    [
                                      "top",
                                      "上揃え",
                                      AlignVerticalJustifyStart,
                                    ],
                                    [
                                      "middle",
                                      "上下中央揃え",
                                      AlignVerticalJustifyCenter,
                                    ],
                                    [
                                      "bottom",
                                      "下揃え",
                                      AlignVerticalJustifyEnd,
                                    ],
                                  ] as const
                                ).map(([value, label, Icon]) => (
                                  <button
                                    key={value}
                                    aria-label={`文字を${label}`}
                                    aria-pressed={
                                      (element.verticalAlign ?? "top") === value
                                    }
                                    title={label}
                                    onClick={() =>
                                      updateTextBase({ verticalAlign: value })
                                    }
                                  >
                                    <Icon size={17} />
                                    <span>
                                      {value === "middle" ? "中央揃え" : label}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                          <label>
                            文字の色
                            <input
                              type="color"
                              aria-label="文字の色"
                              value={element.color}
                              onChange={(e) =>
                                updateTextBase({ color: e.target.value })
                              }
                            />
                          </label>
                          <label>
                            ハイライト
                            <input
                              type="color"
                              aria-label="ハイライトの色"
                              value={element.highlight ?? "#ffffff"}
                              onChange={(e) =>
                                updateTextBase({ highlight: e.target.value })
                              }
                            />
                          </label>
                          {element.highlight && (
                            <button
                              className="quiet"
                              onClick={() =>
                                updateTextBase({ highlight: undefined })
                              }
                            >
                              ハイライトを消す
                            </button>
                          )}
                        </details>
                      </>
                    )}
                    {element.type === "table" && (
                      <TableInspector
                        key={element.id}
                        element={element}
                        onWhole={() => setCellRangeMode(false)}
                        selection={cellSelection}
                        cells={
                          <TableCellControls
                            element={element}
                            keys={
                              cellSelection?.id === element.id
                                ? cellSelection.keys
                                : []
                            }
                            rangeMode={cellRangeMode}
                            message={tableMessage}
                            onRangeMode={() => {
                              setCellRangeMode(!cellRangeMode);
                              setTableMessage("");
                            }}
                            onChange={updateElement}
                          />
                        }
                        whole={
                          <TableControls
                            element={element}
                            onChange={updateElement}
                          />
                        }
                      />
                    )}
                    {element.type === "chart" && (
                      <ChartControls
                        element={element}
                        onChange={updateElement}
                      />
                    )}
                    {element.type === "line" && (
                      <ConnectorControls
                        element={element}
                        elements={slide.elements}
                        onChange={updateElement}
                      />
                    )}
                    {element.type === "image" && !element.drawing && (
                      <ImageControls
                        key={`image-${element.id}`}
                        element={element}
                        disabled={!editable || imageCropping}
                        onChange={updateElement}
                        onReplace={onReplaceImage}
                      />
                    )}
                    {(element.type === "shape" || element.type === "line") && (
                      <StrokeControls
                        key={`stroke-${element.id}`}
                        element={element}
                        onChange={updateElement}
                      />
                    )}
                  </>
                )
              }
              layout={
                chosen.length > 0 ? (
                  <>
                    {chosen.length > 1 && (
                      <MultiFormatting
                        elements={chosen}
                        onText={onFormatTexts}
                        onShape={onFormatShapes}
                      />
                    )}
                    <ObjectLayout
                      elements={chosen}
                      allElements={slide.elements}
                      primaryId={selected}
                      onMatchSize={onMatchSize}
                      showActions={false}
                      onArrange={onArrange}
                      onChange={updateElement}
                      onDuplicate={onDuplicate}
                      onDelete={onDeleteSelection}
                    />
                  </>
                ) : null
              }
              links={
                element ? (
                  <ObjectLinkControls
                    key={`link-${element.id}`}
                    element={element}
                    book={linkDeck}
                    onChange={updateElement}
                    onOpen={onOpenLink}
                  />
                ) : null
              }
            />
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
