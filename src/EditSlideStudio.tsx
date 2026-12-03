import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Pencil,
  Shapes,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { api } from "./cloud";
import { Canvas } from "./Canvas";
import type { EditSlideDefView } from "./editSlides";
import { useEditSlides } from "./EditSlideContext";
import { emptyInkImage } from "./InkObject";
import type { Element, Slide } from "./model";

/** The one-slide studio: a student edits their own copy of the
 * teacher's base slide. The full Editor is bound to the shared
 * workbook, so this reuses only the Canvas surface plus a small
 * toolbar (text, shapes, photos, hand-drawing, order, background).
 * Saves are automatic, at most one per ~2.5 seconds, and carry the
 * last seen updated stamp; a 409 means someone (the same student in
 * another tab) saved first, so the newest copy is reloaded. */
export function EditSlideStudio({
  def,
  onClose,
}: {
  def: EditSlideDefView;
  onClose: () => void;
}) {
  const ctx = useEditSlides();
  const feedback = ctx.feedback.filter(
    (f) => f.targetKind === "editslide" && f.targetId === def.id,
  );
  const reopenActive = feedback.some((f) => f.reopen === 1);
  const [slide, setSlide] = useState<Slide>(
    () => def.mine?.slide ?? structuredClone(def.base),
  );
  const [selected, setSelected] = useState<string | undefined>();
  const [selectedInk, setSelectedInk] = useState<number | undefined>();
  const [state, setState] = useState<"saved" | "dirty" | "saving" | "error">(
    "saved",
  );
  const [message, setMessage] = useState("");
  // Group mode (stage 3b): the newest stamp a save conflicted
  // with. The student chooses: reload it, or overwrite with their
  // own content (the overwrite save carries that stamp, so the
  // server's group check runs again — no unchecked path).
  const [conflict, setConflictState] = useState<number | null>(null);
  const conflictRef = useRef<number | null>(null);
  const setConflict = (stamp: number | null) => {
    conflictRef.current = stamp;
    setConflictState(stamp);
  };
  const group = def.mode === "group";
  // The group this screen opened under (stage 3b review): saves
  // always claim it, never the group a later refresh reports —
  // if the student was moved to another group mid-edit, the
  // server answers the group-changed 409 and this screen closes
  // instead of overwriting the new group's slide.
  const openedGroupId = useRef(def.groupId);
  const groupGoneRef = useRef(false);
  const noteGroupGone = () => {
    if (groupGoneRef.current) return;
    groupGoneRef.current = true;
    setState("error");
    setMessage("班が変わりました。この画面を閉じます。");
    setTimeout(() => onClose(), 2500);
  };
  const baseUpdated = useRef(def.mine?.updated ?? 0);
  const slideRef = useRef(slide);
  slideRef.current = slide;
  const dirty = useRef(false);
  const saving = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function save() {
    if (saving.current || !dirty.current) return;
    // While a conflict awaits the student's choice, autosave
    // stays out of the way (stage 3b review).
    if (conflictRef.current !== null) return;
    if (groupGoneRef.current) return;
    saving.current = true;
    setState("saving");
    try {
      const data = await api<{ editSlides: EditSlideDefView[] }>(
        `/api/decks/${ctx.deckId}/edit-slides/${def.id}/answer?ecaps=editgroup`,
        {
          method: "POST",
          body: JSON.stringify({
            slide: slideRef.current,
            baseUpdated: baseUpdated.current,
            ...(group ? { groupId: openedGroupId.current } : {}),
          }),
        },
      );
      const mine = data.editSlides.find((d) => d.id === def.id)?.mine;
      if (mine) baseUpdated.current = mine.updated;
      dirty.current = false;
      ctx.update(data.editSlides);
      setState("saved");
      setMessage("");
    } catch (e) {
      const err = e as Error & { status?: number; code?: string };
      if (err.code === "group-changed") {
        // The student's group changed mid-edit: never offer an
        // overwrite into the new group (stage 3b review).
        noteGroupGone();
        return;
      }
      if (err.status === 409) {
        const list = await ctx.refreshDirect();
        const fresh = list.find((d) => d.id === def.id);
        if (
          group &&
          fresh &&
          (fresh.groupId ?? null) !== (openedGroupId.current ?? null)
        ) {
          noteGroupGone();
          return;
        }
        if (group && fresh?.mine && dirty.current) {
          // A groupmate saved first. Keep this student's work and
          // let them choose — never silently discard it.
          setConflict(fresh.mine.updated);
          setState("error");
          setMessage(
            "班のほかの人が新しい版を保存しました。読み直すか、自分の内容で上書きできます。",
          );
        } else if (fresh?.mine) {
          // Reload the newest copy rather than overwriting it.
          baseUpdated.current = fresh.mine.updated;
          setSlide(fresh.mine.slide);
          dirty.current = false;
          setState("saved");
          setMessage(
            "ほかの画面で保存されたため、最新の状態を読み直しました。",
          );
        } else setState("error");
      } else {
        setState("error");
        setMessage(err.message);
      }
    } finally {
      saving.current = false;
    }
  }
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    if (!group) return;
    let stopped = false;
    const timer = setInterval(() => {
      void (async () => {
        if (saving.current || conflictRef.current !== null) return;
        if (groupGoneRef.current) return;
        // Light probe first (stage 3b review): only the caller's
        // group and their answer's version stamp. The full list —
        // and with it the slide content — is fetched only when
        // the stamp actually moved.
        const version = await ctx.answerVersion(def.id).catch(() => null);
        if (stopped || !version) return;
        if (version.groupId !== (openedGroupId.current ?? null)) {
          noteGroupGone();
          return;
        }
        if (
          version.updated === null ||
          version.updated === baseUpdated.current
        )
          return;
        const list = await ctx.refreshDirect().catch(() => null);
        if (stopped || !list) return;
        const fresh = list.find((d) => d.id === def.id);
        if (!fresh?.mine) return;
        if (fresh.mine.updated === baseUpdated.current) return;
        if (!dirty.current) {
          // Untouched: adopt the groupmate's newer version
          // silently (design review, stage 3b).
          baseUpdated.current = fresh.mine.updated;
          setSlide(fresh.mine.slide);
          setState("saved");
        } else {
          // Holding unsaved work: stop and let them choose.
          setConflict(fresh.mine.updated);
          setState("error");
          setMessage(
            "班のほかの人が新しい版を保存しました。読み直すか、自分の内容で上書きできます。",
          );
        }
      })();
    }, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, def.id]);
  useEffect(() => {
    const timer = setInterval(() => void saveRef.current(), 2500);
    return () => {
      clearInterval(timer);
      void saveRef.current();
    };
  }, []);

  function change(next: Slide) {
    setSlide(next);
    dirty.current = true;
    setState("dirty");
  }
  function onChange(e: Element) {
    change({
      ...slideRef.current,
      elements: slideRef.current.elements.map((x) =>
        x.id === e.id ? e : x,
      ),
    });
  }
  function onChangeMany(elements: Element[]) {
    const byId = new Map(elements.map((e) => [e.id, e]));
    change({
      ...slideRef.current,
      elements: slideRef.current.elements.map((x) => byId.get(x.id) ?? x),
    });
  }
  function add(element: Element) {
    if (slideRef.current.elements.length >= 200) return;
    change({ ...slideRef.current, elements: [...slideRef.current.elements, element] });
    setSelected(element.id);
  }
  const selectedElement = slide.elements.find((e) => e.id === selected);
  function moveSelection(delta: number) {
    if (!selected) return;
    const elements = [...slideRef.current.elements];
    const at = elements.findIndex((e) => e.id === selected);
    const to = at + delta;
    if (at < 0 || to < 0 || to >= elements.length) return;
    const [item] = elements.splice(at, 1);
    elements.splice(to, 0, item);
    change({ ...slideRef.current, elements });
  }

  return (
    <div className="edit-studio-overlay">
      <section
        className="edit-studio"
        role="dialog"
        aria-modal="true"
        aria-label="自分のスライドを作る"
      >
        <header>
          <h2>
            {group
              ? `班のスライドを作る${def.groupName ? `（${def.groupName}）` : ""}`
              : "自分のスライドを作る"}
          </h2>
          {group && def.mine?.lastEditorName && (
            <span className="edit-studio-last">
              最後の保存：{def.mine.lastEditorName}さん
            </span>
          )}
          <span className="edit-studio-state" role="status">
            {state === "saving"
              ? "保存中…"
              : state === "dirty"
                ? "まだ届いていません。画面を閉じないでください"
                : state === "error"
                  ? "保存できませんでした。画面を閉じないで、先生に知らせてください"
                  : "保存しました"}
          </span>
          <button
            className="button outline"
            aria-label="閉じる"
            onClick={() => {
              void saveRef.current();
              onClose();
            }}
          >
            <X size={18} />
          </button>
        </header>
        {message && (
          <p className="edit-studio-message" role="status">
            {message}
          </p>
        )}
        {conflict !== null && (
          <div className="edit-studio-conflict">
            <button
              className="button outline"
              onClick={() => {
                void (async () => {
                  const list = await ctx.refreshDirect();
                  const fresh = list.find((d) => d.id === def.id);
                  if (fresh?.mine) {
                    baseUpdated.current = fresh.mine.updated;
                    setSlide(fresh.mine.slide);
                    dirty.current = false;
                    setConflict(null);
                    setState("saved");
                    setMessage("最新の状態を読み直しました。");
                  }
                })();
              }}
            >
              最新の状態を読み直す
            </button>
            <button
              className="button primary"
              onClick={() => {
                baseUpdated.current = conflict;
                setConflict(null);
                void saveRef.current();
              }}
            >
              自分の内容で上書き保存
            </button>
          </div>
        )}
        {feedback.length > 0 && (
          <div className="edit-studio-feedback">
            {feedback.slice(0, 3).map((f) => (
              <p key={f.id}>
                {f.stamp && <span className="stamp">{f.stamp}</span>}
                {f.text}
              </p>
            ))}
            {reopenActive && (
              <button
                className="button primary"
                onClick={() => {
                  void (async () => {
                    await saveRef.current();
                    try {
                      await ctx.resubmitFeedback(def.id);
                      onClose();
                    } catch (e) {
                      setState("error");
                      setMessage((e as Error).message);
                    }
                  })();
                }}
              >
                出し直す
              </button>
            )}
          </div>
        )}
        <div className="edit-studio-tools">
          <button
            className="tool-button"
            onClick={() =>
              add({
                id: crypto.randomUUID(),
                type: "text",
                x: 120,
                y: 120,
                w: 480,
                h: 80,
                text: "文字を入力",
                fontSize: 32,
                color: "#173d38",
              })
            }
          >
            <Type size={18} /> 文字
          </button>
          <button
            className="tool-button"
            onClick={() =>
              add({
                id: crypto.randomUUID(),
                type: "shape",
                shape: "rect",
                x: 120,
                y: 120,
                w: 240,
                h: 160,
                fill: "#dbeafe",
                stroke: "#587d59",
              })
            }
          >
            <Shapes size={18} /> 四角
          </button>
          <button
            className="tool-button"
            onClick={() =>
              add({
                id: crypto.randomUUID(),
                type: "shape",
                shape: "circle",
                x: 120,
                y: 120,
                w: 180,
                h: 180,
                fill: "#fde68a",
                stroke: "#587d59",
              })
            }
          >
            <Shapes size={18} /> 丸
          </button>
          <button
            className="tool-button"
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus size={18} /> 写真
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            aria-label="写真のファイル"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const { src } = await api<{ src: string }>(
                  `/api/decks/${ctx.deckId}/edit-slides/${def.id}/answer-assets${
                    group && openedGroupId.current
                      ? `?group=${openedGroupId.current}`
                      : ""
                  }`,
                  { method: "POST", body: file },
                );
                add({
                  id: crypto.randomUUID(),
                  type: "image",
                  x: 160,
                  y: 100,
                  w: 320,
                  h: 240,
                  src,
                });
              } catch (err) {
                setState("error");
                setMessage((err as Error).message);
              }
            }}
          />
          <button
            className="tool-button"
            onClick={() =>
              add({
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
              })
            }
          >
            <Pencil size={18} /> 手描き
          </button>
          <span className="small-divider" aria-hidden="true" />
          <button
            className="tool-button"
            disabled={!selected}
            onClick={() => moveSelection(1)}
          >
            <ArrowUp size={18} /> 前へ
          </button>
          <button
            className="tool-button"
            disabled={!selected}
            onClick={() => moveSelection(-1)}
          >
            <ArrowDown size={18} /> 後ろへ
          </button>
          <button
            className="tool-button"
            disabled={!selectedElement}
            onClick={() => {
              if (!selectedElement) return;
              add({
                ...selectedElement,
                id: crypto.randomUUID(),
                x: Math.min(selectedElement.x + 24, 700),
                y: Math.min(selectedElement.y + 24, 380),
              });
            }}
          >
            <Copy size={18} /> 複製
          </button>
          <button
            className="tool-button"
            disabled={!selected}
            onClick={() => {
              change({
                ...slideRef.current,
                elements: slideRef.current.elements.filter(
                  (e) => e.id !== selected,
                ),
              });
              setSelected(undefined);
            }}
          >
            <Trash2 size={18} /> 削除
          </button>
          <label className="edit-studio-bg">
            背景
            <input
              type="color"
              value={slide.background}
              onChange={(e) =>
                change({ ...slideRef.current, background: e.target.value })
              }
            />
          </label>
        </div>
        <div className="edit-studio-canvas">
          <Canvas
            slide={slide}
            editable
            selected={selected}
            onSelect={(id) => setSelected(id)}
            selectedInkIndex={selectedInk}
            onSelectInk={setSelectedInk}
            onChange={onChange}
            onChangeMany={onChangeMany}
          />
        </div>
        <p className="edit-studio-note">
          {group
            ? "保存は自動です。写真は班のスライドにだけ使え、見られるのは先生と班のみんなだけです。"
            : "保存は自動です。写真は自分のスライドにだけ使え、見られるのは先生と自分だけです。"}
        </p>
      </section>
    </div>
  );
}
