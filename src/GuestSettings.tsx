import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal } from "lucide-react";

/** Form controls live in a settings panel, not in an arrow-key action menu.
 * The panel is portalled to the body and fixed under the trigger: the
 * header's action row scrolls horizontally (overflow-x: auto), which
 * clips any absolutely positioned descendant vertically — the panel
 * used to open invisibly inside that clip area. */
export function GuestSettings({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const place = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    if (window.innerWidth <= 760) {
      setPanelStyle({ left: 8, right: 8, top: 56, width: "auto" });
    } else {
      setPanelStyle({
        top: rect.bottom + 8,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
  };
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector("select")?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (root.current?.contains(event.target)) return;
      if (panel.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open ]);
  const containsFocus = (related: EventTarget | null) =>
    related instanceof Node &&
    (root.current?.contains(related) || panel.current?.contains(related));
  return (
    <div
      ref={root}
      className="guest-settings"
      onBlur={(event) => {
        if (!containsFocus(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        className="button outline"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="dialog"
        onClick={() => {
          if (!open) place();
          setOpen(!open);
        }}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        <span>ゲストの設定</span>
      </button>
      {open &&
        createPortal(
          <section
            ref={panel}
            id={id}
            role="dialog"
            aria-label="ゲストの表示設定"
            className="guest-settings-panel"
            style={panelStyle}
            onBlur={(event) => {
              if (!containsFocus(event.relatedTarget)) setOpen(false);
            }}
          >
            <h2>ゲストの設定</h2>
            {children}
          </section>,
          document.body,
        )}
    </div>
  );
}
