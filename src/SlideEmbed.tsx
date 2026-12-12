import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { AppWindow, MousePointer2, Move, Users } from "lucide-react";
import type { Element } from "./model";
import {
  embedDisplayUrl,
  embedHostName,
  isEmbedPoster,
  type EmbedOutputDecl,
} from "./embedBinding";
import {
  useEmbedAnswerBridge,
  type EmbedReview,
} from "./useEmbedAnswerBridge";
import { useWorksheets } from "./WorksheetContext";
import { EmbedShareGallery, useEmbedShared } from "./EmbedShareGallery";

/**
 * スライドに埋め込んだWebアプリ。
 * - 大きく表示する画面（発表・集合・編集）ではアプリがそのまま動く
 * - 編集画面では、移動・選択できるように透明な板で覆い、「操作する」で
 *   アプリ側に切り替える
 * - サムネイルなどの静止表示では、アプリを起動せず場所だけを示す。
 *   橋渡しスクリプトを入れた自作アプリから撮影画像が届いていれば、
 *   その画像をサムネイルにする
 * - 撮影画像がまだ無い場合、編集画面で読み込んだタイミングで
 *   アプリ側へ撮影を求める（届いた画像は onPoster で保存される）
 * - アプリが出力を宣言（hello）すると、先生が結びつけた回答欄へ
 *   アプリの結果を保存する（useEmbedAnswerBridge、docs/embed-apps.md）。
 *   編集画面では宣言を onDeclared で要素に控える
 */
export function SlideEmbed({
  element,
  interactive = false,
  guarded = false,
  onMoveStart,
  onPoster,
  onDeclared,
  review,
}: {
  element: Element;
  interactive?: boolean;
  /**
   * 発表画面用。アプリを直接さわれるのは「アプリを操作する」を押した
   * 間だけにし、それ以外は透明な板で覆って、キー・スワイプ・クリックを
   * 発表側（スライド移動や発表の終了）に残す。アプリに一度さわると
   * キーボードの受け手がアプリ側へ移り、矢印キーもEscも発表側に
   * 届かなくなるための対策（編集画面の覆いと同じ考え方）。
   */
  guarded?: boolean;
  /** 先生が生徒の状態を見るだけで開くとき（授業コンソール）。 */
  review?: EmbedReview;
  onMoveStart?: (event: PointerEvent<HTMLElement>) => void;
  onPoster?: (image: string) => void;
  onDeclared?: (declared: EmbedOutputDecl[]) => void;
}) {
  const [operating, setOperating] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // 再描画のたびに撮影要求を繰り返さないよう、要求回数は部品の生存期間で数える
  const asksRef = useRef(0);
  const asksUrlRef = useRef("");
  const url = element.embed?.url ?? "";
  // 保存済みの共有リンク等も表示時に埋め込み可能な形へ直す（YouTube）。
  const frameUrl = embedDisplayUrl(url);
  const poster = element.embed?.poster;
  const host = embedHostName(url) || "Webアプリ";
  // Apps uploaded to VHSlide itself are served from /api/pub/apps
  // under a sandbox CSP, so the frame's origin is opaque ("null"):
  // the snapshot request must go out with "*" and the answer is
  // recognised by its source window plus that opaque origin. The
  // bridge inside them is injected by the server at serve time.
  const uploaded = (() => {
    try {
      const parsed = new URL(url);
      return (
        parsed.origin === location.origin &&
        /^\/api\/pub\/apps\/[a-f0-9-]{36}$/.test(parsed.pathname)
      );
    } catch {
      return false;
    }
  })();

  const bridge = useEmbedAnswerBridge({
    iframeRef,
    url,
    uploaded,
    embed: element.embed,
    elementId: element.id,
    interactive,
    editing: !!onMoveStart,
    review,
    onDeclared,
  });

  // 途中状態の生徒への一覧共有（0.188.0）：先生が共有中のアプリでは、
  // 回答者に「みんなの画面を見る」入口を出す。
  const worksheets = useWorksheets();
  const shared = useEmbedShared(
    worksheets.deckId ?? "",
    element.id,
    interactive && !review && bridge.role === "respondent",
  );

  useEffect(() => {
    if (!interactive || !onPoster || poster || !loaded) return;
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) return;
    let origin = "";
    try {
      origin = new URL(url).origin;
    } catch {
      return;
    }
    if (asksUrlRef.current !== url) {
      asksUrlRef.current = url;
      asksRef.current = 0;
    }
    if (asksRef.current >= 4) return;
    let done = false;
    let timer = 0;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      if (uploaded ? event.origin !== "null" : event.origin !== origin)
        return;
      const data = event.data as { type?: string; image?: unknown } | null;
      if (!data || data.type !== "vhslide-embed:snapshot") return;
      if (!isEmbedPoster(data.image)) return;
      done = true;
      onPoster(data.image);
    };
    window.addEventListener("message", onMessage);
    const ask = () => {
      if (done || asksRef.current >= 4) return;
      asksRef.current += 1;
      iframe.contentWindow?.postMessage(
        { type: "vhslide-embed:request-snapshot", version: 1 },
        uploaded ? "*" : origin,
      );
      timer = window.setTimeout(ask, 2500);
    };
    timer = window.setTimeout(ask, 900);
    return () => {
      done = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [interactive, onPoster, poster, loaded, url, uploaded]);

  if (!interactive) {
    if (poster)
      return (
        <div
          className="slide-embed-placeholder has-poster"
          aria-label={`埋め込みアプリ：${host}`}
        >
          <img src={poster} alt="" />
          <span className="slide-embed-poster-chip">
            <AppWindow size={12} aria-hidden="true" />
            {host}
          </span>
        </div>
      );
    return (
      <div className="slide-embed-placeholder" aria-label={`埋め込みアプリ：${host}`}>
        <AppWindow size={26} aria-hidden="true" />
        <strong>Webアプリ</strong>
        <span>{host}</span>
        <small>開くとここで操作できます</small>
      </div>
    );
  }
  const editing = !!onMoveStart;
  const guardedView = guarded && !editing;
  const endOperation = () => {
    setOperating(false);
    // キーボードの受け手を発表側へ戻す（ボタンに移った受け手でも
    // 矢印キー・Escは効くが、アプリ側に残さないよう明示的に外す）。
    iframeRef.current?.blur();
  };
  return (
    <div
      className="slide-embed"
      data-slide-embed={interactive}
      data-embed-element={element.id}
    >
      <iframe
        ref={iframeRef}
        src={frameUrl}
        title={`埋め込みアプリ（${host}）`}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-pointer-lock"
        allow="autoplay; fullscreen; camera; microphone; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="lazy"
        onLoad={() => setLoaded(true)}
      />
      {bridge.keepsState && (
        <span className="slide-embed-state-note">
          このアプリの入力は保存され、先生も見ることができます
        </span>
      )}
      {bridge.saved && (
        <span className="slide-embed-saved" role="status">
          アプリの結果を回答欄に保存しました
        </span>
      )}
      {shared && (
        <button
          type="button"
          className="slide-embed-share-open"
          onClick={() => setGalleryOpen(true)}
        >
          <Users size={14} aria-hidden="true" />
          みんなの画面を見る
        </button>
      )}
      {galleryOpen && worksheets.deckId && (
        <EmbedShareGallery
          deckId={worksheets.deckId}
          element={element}
          onClose={() => setGalleryOpen(false)}
        />
      )}
      {guardedView && !operating && (
        <>
          <div className="slide-embed-shield is-present-guard" />
          <button
            type="button"
            className="slide-embed-operate"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setOperating(true)}
          >
            <MousePointer2 size={14} aria-hidden="true" />
            アプリを操作する
          </button>
        </>
      )}
      {guardedView && operating && (
        <button
          type="button"
          className="slide-embed-operate is-operating"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={endOperation}
        >
          操作を終わる（スライド移動に戻る）
        </button>
      )}
      {editing && !operating && (
        <>
          <div
            className="slide-embed-shield"
            onPointerDown={onMoveStart}
            title="ドラッグで移動できます"
          >
            <span className="slide-embed-shield-label">
              <Move size={15} aria-hidden="true" />
              {host}
            </span>
          </div>
          <button
            type="button"
            className="slide-embed-operate"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setOperating(true)}
          >
            <MousePointer2 size={14} aria-hidden="true" />
            アプリを操作する
          </button>
        </>
      )}
      {editing && operating && (
        <button
          type="button"
          className="slide-embed-operate is-operating"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => setOperating(false)}
        >
          操作を終わる（移動できる状態にもどす）
        </button>
      )}
    </div>
  );
}
