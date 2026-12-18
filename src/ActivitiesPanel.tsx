import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useWorksheets } from "./WorksheetContext";
import { useStudentText } from "./StudentTextContext";
type Kind = "survey" | "worksheet" | "gallery" | "fields" | "apps" | "thinking" | "prevanswer" | "editslide" | "create" | "results";
type Group = "create" | "view" | "share" | "work" | "gallery";
const Context = createContext({
  open: false,
  active: "worksheet" as Kind,
  close: (_completed = false) => {},
  launch: (_kind: Kind, _element: HTMLElement) => {},
  busy: false,
  setBusy: (_busy: boolean) => {},
  select: (_kind: Kind) => {},
});
export const useActivityPanel = () => useContext(Context);
export function ActivityPanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false),
    [active, setActive] = useState<Kind>("worksheet"),
    [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  function launch(kind: Kind, element: HTMLElement) {
    if (busy) return;
    trigger.current = element;
    setActive(kind);
    setOpen(true);
  }
  function close(completed = false) {
    if (busy && !completed) return;
    setOpen(false);
    if (completed) setBusy(false);
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus();
      else
        document
          .querySelector<HTMLButtonElement>(
            ".response-field-launch:not(:disabled)",
          )
          ?.focus();
    });
  }
  return (
    <Context.Provider
      value={{
        open,
        active,
        close,
        launch,
        busy,
        setBusy,
        select: (kind) => {
          if (!busy) setActive(kind);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
// The form panel is grouped by what the teacher or student wants
// to do (verbs), not by feature kind: the host gets 作成・編集 /
// 回答・集計 / 共有・提示 and participants get 取り組む /
// みんなの回答. Each group holds the existing per-kind screens as
// sub-entries; the screens themselves (and all saved data) are
// unchanged. A kind can appear in several host groups — the same
// screen entered with a different intent — and every kind has one
// primary group, which is where launches from slides land.
const HOST_GROUPS: { id: Group; label: string; kinds: Kind[] }[] = [
  {
    id: "create",
    label: "作成・編集",
    kinds: ["create", "fields", "survey", "thinking", "prevanswer", "apps", "editslide", "worksheet"],
  },
  { id: "view", label: "回答・集計", kinds: ["results", "worksheet", "survey", "thinking"] },
  {
    id: "share",
    label: "共有・提示",
    kinds: ["worksheet", "survey", "thinking", "editslide", "gallery"],
  },
];
const STUDENT_GROUPS: { id: Group; label: string; kinds: Kind[] }[] = [
  { id: "work", label: "取り組む", kinds: ["worksheet", "survey"] },
  { id: "gallery", label: "みんなの回答", kinds: ["gallery"] },
];
const HOST_PRIMARY: Record<Kind, Group> = {
  create: "create",
  results: "view",
  fields: "create",
  survey: "create",
  thinking: "create",
  prevanswer: "create",
  apps: "create",
  editslide: "create",
  worksheet: "create",
  gallery: "share",
};
const STUDENT_PRIMARY: Record<Kind, Group> = {
  create: "work",
  results: "work",
  worksheet: "work",
  survey: "work",
  gallery: "gallery",
  fields: "work",
  apps: "work",
  thinking: "work",
  prevanswer: "work",
  editslide: "work",
};
export function ActivitiesPanel({
  survey,
  worksheet,
  gallery,
  fields,
  apps,
  thinking,
  prevanswer,
  editslide,
  create,
  results,
  onOpenConsole,
  hasSurveys,
}: {
  survey: ReactNode;
  worksheet: ReactNode;
  gallery: ReactNode;
  fields: ReactNode;
  apps: ReactNode;
  thinking: ReactNode;
  prevanswer: ReactNode;
  editslide: ReactNode;
  create: ReactNode;
  results: ReactNode;
  onOpenConsole?: () => void;
  hasSurveys?: boolean;
}) {
  const ctx = useWorksheets();
  const { open, active, close, busy, select } = useActivityPanel();
  const modal = useRef<HTMLElement>(null);
  const id = useId();
  const student = ctx.enabled && !ctx.host;
  const t = useStudentText();
  const groups = student ? STUDENT_GROUPS : HOST_GROUPS;
  const primary = student ? STUDENT_PRIMARY : HOST_PRIMARY;
  const [group, setGroup] = useState<Group>(() => primary[active]);
  const activeGroup =
    groups.find((g) => g.id === group) ?? groups[0];
  // A launch or an external select can move to a kind outside the
  // current group; follow it to that kind's primary group.
  useEffect(() => {
    if (!activeGroup.kinds.includes(active)) setGroup(primary[active]);
  }, [active, activeGroup, primary]);
  // For a participant with only one kind of work waiting, open the
  // panel on that kind instead of an empty list.
  const wasOpen = useRef(false);
  useEffect(() => {
    const justOpened = open && !wasOpen.current;
    wasOpen.current = open;
    if (!justOpened || !student) return;
    if (active === "worksheet" && ctx.sheets.length === 0 && hasSurveys)
      select("survey");
    else if (active === "survey" && !hasSurveys && ctx.sheets.length > 0)
      select("worksheet");
  }, [open, student, active, ctx.sheets.length, hasSurveys, select]);
  const labels: Record<Kind, string> = {
    survey: student ? t("forms.survey") : "アンケート",
    worksheet: student ? t("forms.worksheet") : "ワークシート",
    gallery: ctx.host ? "回答スライド" : t("forms.groupGallery"),
    fields: "回答欄の追加",
    apps: "アプリ",
    thinking: "思考ツール",
    prevanswer: "前の回答",
    editslide: "生徒の編集用",
    create: "設問を作る",
    results: "集計・一人ずつ",
  };
  const title = labels[active];
  const guide = ctx.host
    ? "作って置く・集まった回答を見る・生徒に出す、の3つの入口です。"
    : t("forms.studentGuide");
  useEffect(() => {
    if (open) modal.current?.focus();
  }, [open ]);
  const tabListKeyDown =
    <T extends string>(items: T[], current: T, pick: (item: T) => void) =>
    (e: React.KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
        return;
      e.preventDefault();
      if (busy) return;
      const next =
        items[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : (items.indexOf(current) +
                  (e.key === "ArrowRight" ? 1 : items.length - 1)) %
                items.length
        ];
      pick(next);
      e.currentTarget
        .querySelector<HTMLButtonElement>(`[data-kind="${next}"],[data-group="${next}"]`)
        ?.focus();
    };
  const pickGroup = (next: Group) => {
    setGroup(next);
    const def = groups.find((g) => g.id === next) ?? groups[0];
    if (!def.kinds.includes(active)) select(def.kinds[0]);
  };
  const subtabId = (kind: Kind) =>
    activeGroup.kinds.length > 1
      ? `${id}-${kind}-tab`
      : `${id}-group-${activeGroup.id}-tab`;
  return (
    <>
      <div
        className="survey-overlay activity-overlay"
        hidden={!open}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
          if (e.key === "Tab") {
            const items = Array.from(
              modal.current?.querySelectorAll<HTMLElement>(
                'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',
              ) ?? [],
            ).filter(
              (el) =>
                el.tabIndex >= 0 &&
                !el.matches(":disabled") &&
                el.getClientRects().length > 0 &&
                getComputedStyle(el).visibility !== "hidden" &&
                !el.closest("[hidden],[inert]") &&
                (!el.closest("details:not([open])") ||
                  (el.tagName === "SUMMARY" &&
                    el.parentElement === el.closest("details:not([open])"))),
            );
            const first = items[0],
              last = items[items.length - 1];
            if (
              e.shiftKey &&
              (document.activeElement === first ||
                document.activeElement === modal.current)
            ) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <section
          className="survey-panel worksheet-panel activity-panel"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          aria-describedby={`${id}-guide`}
          id={id}
          tabIndex={-1}
          ref={modal}
        >
          <span className="visually-hidden" id={`${id}-guide`}>
            {guide}
          </span>
          <header>
            <h2 title={guide}>
              {student ? t("forms.title") : "ユーザーフォーム"}
            </h2>
            <div
            className="activity-tabs"
            role="tablist"
            aria-label={`フォームの切替：${groups.map((g) => g.label).join("・")}`}
            onKeyDown={tabListKeyDown(
              groups.map((g) => g.id),
              activeGroup.id,
              pickGroup,
            )}
          >
            {groups.map((g) => (
              <button
                key={g.id}
                id={`${id}-group-${g.id}-tab`}
                data-group={g.id}
                role="tab"
                aria-selected={activeGroup.id === g.id}
                aria-controls={`${id}-${active}-pane`}
                tabIndex={activeGroup.id === g.id ? 0 : -1}
                disabled={busy}
                onClick={() => pickGroup(g.id)}
              >
                {student
                  ? t(g.id === "work" ? "forms.groupWork" : "forms.groupGallery")
                  : g.label}
              </button>
            ))}
            </div>
            {ctx.host && onOpenConsole && (
                <button
                  type="button"
                  className="button outline activity-console-button"
                  disabled={busy}
                  onClick={() => {
                    close();
                    onOpenConsole();
                  }}
                >
                  授業コンソールを開く
                </button>
              )}
            <button
              className="button outline activity-close"
              aria-label={`${title}を閉じる`}
              disabled={busy}
              onClick={() => close()}
            >
              <X size={18} />
            </button>
          </header>
          {activeGroup.kinds.length > 1 && (
            <div
              className="activity-subtabs"
              role="tablist"
              aria-label={`${activeGroup.label}の項目`}
              onKeyDown={tabListKeyDown(activeGroup.kinds, active, select)}
            >
              {activeGroup.kinds.map((kind) => (
                <button
                  key={kind}
                  id={`${id}-${kind}-tab`}
                  data-kind={kind}
                  role="tab"
                  aria-selected={active === kind}
                  aria-controls={`${id}-${kind}-pane`}
                  aria-label={
                    kind === "survey" && student ? "アンケート" : undefined
                  }
                  tabIndex={active === kind ? 0 : -1}
                  disabled={busy}
                  onClick={() => select(kind)}
                >
                  {kind === "fields" ? "回答欄を追加" : labels[kind]}
                  {kind === "survey" && student && (
                    <small className="activity-tab-note">
                      {t("forms.surveyNote")}
                    </small>
                  )}
                </button>
              ))}
            </div>
          )}
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-survey-pane`}
            aria-labelledby={subtabId("survey")}
            hidden={active !== "survey"}
          >
            {student && (
              <p className="activity-guest-purpose">
                {t("forms.surveyPurpose")}
              </p>
            )}
            {survey}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-worksheet-pane`}
            aria-labelledby={subtabId("worksheet")}
            hidden={active !== "worksheet"}
          >
            {student && (
              <p className="activity-guest-purpose">
                {t("forms.worksheetPurpose")}
              </p>
            )}
            {worksheet}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-fields-pane`}
            aria-labelledby={subtabId("fields")}
            hidden={active !== "fields"}
          >
            {fields}
          </div>
          <div
            className="activity-content activity-gallery-content"
            role="tabpanel"
            id={`${id}-gallery-pane`}
            aria-labelledby={subtabId("gallery")}
            hidden={active !== "gallery"}
          >
            {student && (
              <p className="activity-guest-purpose">
                {t("forms.galleryPurpose")}
              </p>
            )}
            {gallery}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-apps-pane`}
            aria-labelledby={subtabId("apps")}
            hidden={active !== "apps"}
          >
            {apps}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-thinking-pane`}
            aria-labelledby={subtabId("thinking")}
            hidden={active !== "thinking"}
          >
            {thinking}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-editslide-pane`}
            aria-labelledby={subtabId("editslide")}
            hidden={active !== "editslide"}
          >
            {editslide}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-create-pane`}
            aria-labelledby={subtabId("create")}
            hidden={active !== "create"}
          >
            {create}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-results-pane`}
            aria-labelledby={subtabId("results")}
            hidden={active !== "results"}
          >
            {results}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-prevanswer-pane`}
            aria-labelledby={subtabId("prevanswer")}
            hidden={active !== "prevanswer"}
          >
            {prevanswer}
          </div>
        </section>
      </div>
    </>
  );
}
