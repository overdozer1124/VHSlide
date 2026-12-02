import { useEffect, useRef, useState } from "react";

/**
 * The browser can be left with a page magnification other than 100%
 * (for example after an external monitor is disconnected from a
 * Chromebook). That state belongs to the browser tab: the app cannot
 * reset it, a reload keeps it, and the usual pinch gestures land on
 * the app's own surfaces, so the user ends up stuck with no hint.
 * Watch the visual viewport scale and, once it settles away from 1,
 * say what happened and how to get back.
 */
export function PageScaleNotice() {
  const [scale, setScale] = useState<number | null>(null);
  const dismissed = useRef(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      // Wait for the gesture to settle so the notice never fights
      // a pinch that is still in progress.
      timer = setTimeout(() => {
        const current = viewport.scale;
        if (Math.abs(current - 1) > 0.05) {
          if (Math.abs(current - dismissed.current) > 0.01)
            setScale(current);
        } else {
          setScale(null);
          dismissed.current = 0;
        }
      }, 600);
    };
    check();
    viewport.addEventListener("resize", check);
    return () => {
      clearTimeout(timer);
      viewport.removeEventListener("resize", check);
    };
  }, []);
  if (scale === null) return null;
  return (
    <div className="page-scale-notice" role="status">
      <span>
        ブラウザの表示倍率が {Math.round(scale * 100)}%
        になっています。モニターの取り外しなどで残ることがあります。元に戻すには、画面をダブルタップするか、このタブを閉じて開き直してください。
      </span>
      <button
        className="button outline"
        onClick={() => {
          dismissed.current = scale;
          setScale(null);
        }}
      >
        閉じる
      </button>
    </div>
  );
}
