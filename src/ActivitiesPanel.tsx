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
type Kind = "survey" | "worksheet" | "gallery" | "fields" | "apps" | "thinking" | "prevanswer" | "editslide";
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
export function ActivitiesPanel({
  survey,
  worksheet,
  gallery,
  fields,
  apps,
  thinking,
  prevanswer,
  editslide,
  onOpenConsole,
}: {
  survey: ReactNode;
  worksheet: ReactNode;
  gallery: ReactNode;
  fields: ReactNode;
  apps: ReactNode;
  thinking: ReactNode;
  prevanswer: ReactNode;
  editslide: ReactNode;
  onOpenConsole?: () => void;
}) {
  const ctx = useWorksheets();
  const { open, active, close, busy, select } = useActivityPanel();
  const modal = useRef<HTMLElement>(null);
  const id = useId();
  // The host manages answer-slide sharing from the teacher console
  // (生徒のスライド mode); the gallery tab remains for participants,
  // whose only action there is opening the shared slides.
  const kinds: Kind[] =
    ctx.enabled && !ctx.host
      ? ["worksheet", "survey", "gallery"]
      : ["worksheet", "survey", "thinking", "fields", "prevanswer", "editslide", "apps"];
  const labels: Record<Kind, string> = {
    survey: "アンケート",
    worksheet: "ワークシート",
    gallery: "回答スライド",
    fields: "回答欄の追加",
    apps: "アプリ",
    thinking: "思考ツール",
    prevanswer: "前の回答",
    editslide: "生徒の編集用",
  };
  const title = labels[active];
  const guide = ctx.host
    ? "生徒に書いてもらうもの・考えてもらうものを、作ってスライドに置く入口です。"
    : "先生から共有された回答スライドなどを見る入口です。";
  useEffect(() => {
    if (open) modal.current?.focus();
  }, [open]);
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
            <h2 title={guide}>ユーザーフォーム</h2>
            <div
            className="activity-tabs"
            role="tablist"
            aria-label={`フォームの切替：${kinds.map((k) => labels[k]).join("・")}`}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                return;
              e.preventDefault();
              if (busy) return;
              const next =
                kinds[
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? kinds.length - 1
                      : (kinds.indexOf(active) +
                          (e.key === "ArrowRight" ? 1 : kinds.length - 1)) %
                        kinds.length
                ];
              select(next);
              e.currentTarget
                .querySelector<HTMLButtonElement>(`[data-kind="${next}"]`)
                ?.focus();
            }}
          >
            {kinds.map((kind) => (
              <button
                key={kind}
                id={`${id}-${kind}-tab`}
                data-kind={kind}
                role="tab"
                aria-selected={active === kind}
                aria-controls={`${id}-${kind}-pane`}
                tabIndex={active === kind ? 0 : -1}
                disabled={busy}
                onClick={() => select(kind)}
              >
                {kind === "fields" ? "回答欄を追加" : labels[kind]}
              </button>
            ))}
            </div>
            {ctx.host &&
              onOpenConsole &&
              ["worksheet", "survey", "thinking", "editslide"].includes(
                active,
              ) && (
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
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-survey-pane`}
            aria-labelledby={`${id}-survey-tab`}
            hidden={active !== "survey"}
          >
            {ctx.enabled && !ctx.host && (
              <p className="activity-guest-purpose">
                先生のアンケートに答える場所です。
              </p>
            )}
            {survey}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-worksheet-pane`}
            aria-labelledby={`${id}-worksheet-tab`}
            hidden={active !== "worksheet"}
          >
            {ctx.enabled && !ctx.host && (
              <p className="activity-guest-purpose">
                先生のワークシートに答える場所です。自分の回答の確認もできます。
              </p>
            )}
            {worksheet}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-fields-pane`}
            aria-labelledby={`${id}-fields-tab`}
            hidden={active !== "fields"}
          >
            {fields}
          </div>
          <div
            className="activity-content activity-gallery-content"
            role="tabpanel"
            id={`${id}-gallery-pane`}
            aria-labelledby={`${id}-gallery-tab`}
            hidden={active !== "gallery"}
          >
            {ctx.enabled && !ctx.host && (
              <p className="activity-guest-purpose">
                先生が共有した、みんなの回答スライドを見る場所です。
              </p>
            )}
            {gallery}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-apps-pane`}
            aria-labelledby={`${id}-apps-tab`}
            hidden={active !== "apps"}
          >
            {apps}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-thinking-pane`}
            aria-labelledby={`${id}-thinking-tab`}
            hidden={active !== "thinking"}
          >
            {thinking}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-editslide-pane`}
            aria-labelledby={`${id}-editslide-tab`}
            hidden={active !== "editslide"}
          >
            {editslide}
          </div>
          <div
            className="activity-content"
            role="tabpanel"
            id={`${id}-prevanswer-pane`}
            aria-labelledby={`${id}-prevanswer-tab`}
            hidden={active !== "prevanswer"}
          >
            {prevanswer}
          </div>
        </section>
      </div>
    </>
  );
}
