/**
 * The LessonSpec import entry: paste a spec (or review a file that
 * was already converted), see validation errors in plain words with
 * an "AIへの修正依頼をコピー" button, assign images to frames, then
 * open the rebuilt deck through the normal open flow. The engine
 * always rebuilds from the spec; a delivered deck JSON is never
 * trusted.
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Deck } from "./model";
import {
  LessonSpecError,
  buildFixRequest,
  bytesToBase64,
  imageMime,
  importSpecText,
  teacherErrorLines,
  MAX_IMAGE_BYTES,
} from "./lessonEngine";
import type { LessonError, LessonFrame } from "./lessonEngine";

export type LessonImportState =
  | { mode: "paste" }
  | { mode: "errors"; errors: LessonError[] }
  | { mode: "review"; deck: Deck; frames: LessonFrame[]; warnings: string[] };

type Props = {
  state: LessonImportState;
  onClose: () => void;
  onOpen: (deck: Deck) => void;
};

function replaceFrameWithImage(
  deck: Deck,
  elementId: string,
  src: string,
  altText: string,
): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => ({
      ...slide,
      elements: slide.elements.map((el) =>
        el.id === elementId
          ? {
              id: el.id,
              type: "image" as const,
              x: el.x,
              y: el.y,
              w: el.w,
              h: el.h,
              src,
              altText,
            }
          : el,
      ),
    })),
  };
}

export function LessonImportDialog({ state, onClose, onOpen }: Props) {
  const [mode, setMode] = useState(state.mode);
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<LessonError[]>(
    state.mode === "errors" ? state.errors : [],
  );
  const [deck, setDeck] = useState<Deck | null>(
    state.mode === "review" ? state.deck : null,
  );
  const [frames, setFrames] = useState<LessonFrame[]>(
    state.mode === "review" ? state.frames : [],
  );
  const [warnings, setWarnings] = useState<string[]>(
    state.mode === "review" ? state.warnings : [],
  );
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState("");

  function convert() {
    setLocalError("");
    try {
      const result = importSpecText(text);
      setWarnings(result.warnings);
      if (result.report.frames.length) {
        setDeck(result.deck);
        setFrames(result.report.frames);
        setAssigned({});
        setMode("review");
      } else {
        onOpen(result.deck);
      }
    } catch (error) {
      if (error instanceof LessonSpecError) {
        setErrors(error.errors);
        setMode("errors");
      } else {
        setLocalError(
          error instanceof Error ? error.message : "変換できませんでした。",
        );
      }
    }
  }

  async function assignFile(frame: LessonFrame, file: File) {
    setLocalError("");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES) {
      setLocalError(`画像「${file.name}」が大きすぎます（1枚6MBまで）。`);
      return;
    }
    const mime = imageMime(bytes);
    if (!mime) {
      setLocalError(
        `画像「${file.name}」の形式が対応していません（PNG／JPEG／WebP／GIFのみ）。`,
      );
      return;
    }
    const src = `data:${mime};base64,${bytesToBase64(bytes)}`;
    setDeck((current) =>
      current
        ? replaceFrameWithImage(current, frame.elementId, src, frame.note ?? "")
        : current,
    );
    setAssigned((current) => ({ ...current, [frame.elementId]: file.name }));
  }

  async function assignMany(files: FileList) {
    for (const file of [...files]) {
      const frame = frames.find(
        (f) => f.fileName === file.name && !assigned[f.elementId],
      );
      if (frame) await assignFile(frame, file);
    }
  }

  async function copyFixRequest() {
    try {
      await navigator.clipboard.writeText(buildFixRequest(errors));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setLocalError("コピーできませんでした。ブラウザの権限を確認してください。");
    }
  }

  return createPortal(
    <div
      className="modal-backdrop"
      onPointerDown={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <section
        className="lesson-import-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="教材スペックから作る"
      >
        <header>
          <div>
            <h2>教材スペックから作る</h2>
            <p>
              AIが作ったLessonSpecを取り込み、VHSlideの中で教材に組み立て直します。
            </p>
          </div>
          <button className="quiet" onClick={onClose}>
            閉じる
          </button>
        </header>

        {mode === "paste" && (
          <div className="lesson-import-paste">
            <label>
              LessonSpec（JSON）を貼り付け
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={12}
                placeholder='{"format": "vhslide-lessonspec", "specVersion": 1, ...}'
              />
            </label>
            {localError && <p className="lesson-import-error">{localError}</p>}
            <div className="lesson-import-actions">
              <button
                className="primary"
                disabled={!text.trim()}
                onClick={convert}
              >
                教材に変換する
              </button>
            </div>
          </div>
        )}

        {mode === "errors" && (
          <div className="lesson-import-errors">
            <p>
              このスペックは取り込めませんでした（{errors.length}件）。AIに修正を頼む場合は、下のボタンで修正依頼をコピーしてAIに貼ってください。
            </p>
            <ul>
              {teacherErrorLines(errors).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <div className="lesson-import-actions">
              <button className="primary" onClick={() => void copyFixRequest()}>
                {copied ? "コピーしました" : "AIへの修正依頼をコピー"}
              </button>
              <button
                className="quiet"
                onClick={() => {
                  setErrors([]);
                  setMode("paste");
                }}
              >
                貼り付けでやり直す
              </button>
            </div>
          </div>
        )}

        {mode === "review" && deck && (
          <div className="lesson-import-review">
            <p>
              「{deck.title}」（スライド{deck.slides.length}枚）に変換しました。
              {frames.length
                ? `画像の枠が${frames.length}件あります。画像を入れなくても開けます（枠のまま残ります）。`
                : ""}
            </p>
            {warnings.length > 0 && (
              <ul className="lesson-import-warnings">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            {frames.length > 0 && (
              <>
                <div className="lesson-import-bulk">
                  <label className="lesson-import-bulk-label">
                    画像をまとめて選ぶ（ファイル名が目安と一致する枠に自動で入ります）
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      multiple
                      onChange={(e) => {
                        if (e.target.files) void assignMany(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <ul className="lesson-import-frames">
                  {frames.map((frame) => (
                    <li key={frame.elementId}>
                      <div className="lesson-import-frame-info">
                        <strong>{frame.slideTitle}</strong>
                        {frame.note && <span>{frame.note}</span>}
                        {frame.source && <span>出典: {frame.source}</span>}
                        {frame.fileName && (
                          <span>ファイル名の目安: {frame.fileName}</span>
                        )}
                        {assigned[frame.elementId] && (
                          <span className="lesson-import-assigned">
                            {assigned[frame.elementId]} を入れました
                          </span>
                        )}
                      </div>
                      <label className="lesson-import-frame-pick">
                        画像を入れる
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          hidden
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void assignFile(frame, file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {localError && <p className="lesson-import-error">{localError}</p>}
            <div className="lesson-import-actions">
              <button className="primary" onClick={() => onOpen(deck)}>
                この教材を開く
              </button>
            </div>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
