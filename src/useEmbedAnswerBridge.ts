import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { EmbedBinding, EmbedOutputDecl } from "./embedBinding";
import {
  EMBED_ACCEPTS,
  EMBED_COALESCE_MS,
  EMBED_MESSAGES_PER_MINUTE,
  EMBED_PROTOCOL_VERSION,
  EMBED_SAVES_PER_MINUTE,
  EMBED_STATE_COALESCE_MS,
  EMBED_STATE_SAVES_PER_MINUTE_CLIENT,
  EmbedRateWindow,
  checkFieldValue,
  convertEmbedValue,
  embedRole,
  embedTypeFitsField,
  embedValueForApp,
  isEmbedStateSave,
  parseEmbedHello,
  parseEmbedOutput,
  type EmbedErrorReason,
  type EmbedRole,
} from "./embedProtocol";
import { embedImageToAnswer } from "./embedImage";
import { api } from "./cloud";
import { EMBED_STATE_MAX_BYTES, embedStateBytes, isEmbedElementId } from "./embedStates";
import { useWorksheets } from "./WorksheetContext";
import { useAnswers } from "./AnswerStore";
import type {
  WorksheetField,
  WorksheetValues,
  WorksheetView,
} from "./worksheets";

/**
 * 先生が授業コンソールで、生徒1人のアプリの状態を「見るだけ」で開くとき
 * （docs/embed-apps.md、role "reviewer"）。値はその生徒の回答、途中状態は
 * サーバーで先生の閲覧権限を確かめて読み出したもの。
 */
export type EmbedReview = {
  respondentId: string;
  name: string;
  state: string | null;
};
type Context = {
  embed: EmbedBinding | undefined;
  role: EmbedRole;
  worksheets: ReturnType<typeof useWorksheets>;
  answers: ReturnType<typeof useAnswers>;
  review?: EmbedReview;
  /** 途中状態を本人として読み書きできるか（keepState・回答者・要素ID）。 */
  stateWritable: boolean;
  /** 読み込んだ（または直前に保存した）途中状態。 */
  state: string | null;
};

/**
 * 同じ画面の中で、ページを移って戻ったときに最新の途中状態を渡すための控え。
 * 保存の通信より先に戻ってきても、古い状態を読み直さない。
 * キーは 作品:要素:利用者。
 */
const latestStates = new Map<string, string | null>();
type Target = { sheet: WorksheetView; field: WorksheetField };

/** 結びつけのうち、いま開いている作品のワークシートに実在する欄。 */
function resolveTargets(ctx: Context, key: string, decl?: EmbedOutputDecl) {
  const result: Target[] = [];
  const { worksheets } = ctx;
  if (!decl || !worksheets.enabled) return result;
  for (const link of ctx.embed?.outputs ?? []) {
    if (link.key !== key || link.deckId !== worksheets.deckId) continue;
    const sheet = worksheets.sheets.find((s) => s.id === link.worksheetId);
    const field = sheet?.fields.find((f) => f.id === link.fieldId);
    if (sheet && field && embedTypeFitsField(decl.type, field))
      result.push({ sheet, field });
  }
  return result;
}

function declarationOf(
  ctx: Context,
  hello: EmbedOutputDecl[] | null,
  key: string,
) {
  return (
    hello?.find((d) => d.key === key) ??
    ctx.embed?.declared?.find((d) => d.key === key)
  );
}

function ownValues(ctx: Context, sheet: WorksheetView): WorksheetValues {
  if (ctx.review)
    return (
      sheet.results?.responses.find(
        (r) => r.respondentId === ctx.review!.respondentId,
      )?.values ?? {}
    );
  return {
    ...sheet.own?.values,
    ...(ctx.worksheets.readOnly
      ? {}
      : (ctx.answers.draft("worksheet", sheet.id) as WorksheetValues)),
  };
}

/** ready の中身。値は回答者本人のものだけを入れる。 */
function buildReady(
  ctx: Context,
  hello: EmbedOutputDecl[],
  withValues: boolean,
) {
  const keys = [
    ...new Set([
      ...hello.map((d) => d.key),
      ...(ctx.embed?.outputs ?? []).map((l) => l.key),
    ]),
  ];
  const outputs: Record<string, Record<string, unknown>> = {};
  let writable = false;
  for (const key of keys) {
    const decl = declarationOf(ctx, hello, key);
    const targets = resolveTargets(ctx, key, decl);
    if (!decl || !targets.length) {
      outputs[key] = { linked: false };
      continue;
    }
    const open = targets.some((t) => t.sheet.status === "open");
    const keyWritable = ctx.role === "respondent" && open;
    if (keyWritable) writable = true;
    const first = targets[0];
    const entry: Record<string, unknown> = {
      linked: true,
      fieldKind: first.field.kind,
      writable: keyWritable,
    };
    if (
      withValues &&
      (ctx.role === "respondent" || ctx.role === "reviewer")
    ) {
      const value = embedValueForApp(
        first.field,
        decl.type,
        ownValues(ctx, first.sheet)[first.field.id],
      );
      if (value !== undefined) entry.value = value;
    }
    outputs[key] = entry;
  }
  const stateSupported = ctx.embed?.keepState === true;
  const ready: Record<string, unknown> = {
    type: "vhslide-embed:ready",
    version: EMBED_PROTOCOL_VERSION,
    role: ctx.role,
    // 先生が生徒の状態を見ているときは、アプリに入力できない表示を求める。
    readonly: ctx.role === "reviewer",
    // 回答欄か途中状態のどちらかに保存できるとき true（出力ごとは outputs[key].writable）。
    writable: writable || ctx.stateWritable,
    accepts: [...EMBED_ACCEPTS],
    outputs,
    stateSupported,
  };
  if (ctx.role === "reviewer" && ctx.review)
    ready.subject = { name: ctx.review.name };
  if (
    withValues &&
    stateSupported &&
    (ctx.role === "respondent" || ctx.role === "reviewer") &&
    typeof ctx.state === "string" &&
    ctx.state
  )
    ready.state = ctx.state;
  return ready;
}

/**
 * 埋め込みアプリからの hello / output を受け取り、先生が結びつけた
 * 回答欄へ、既存の回答の保存経路（AnswerStore）で保存する。
 * hello を送らないアプリには何も送らない。
 */
export function useEmbedAnswerBridge({
  iframeRef,
  url,
  uploaded,
  embed,
  elementId,
  interactive,
  editing,
  review,
  onDeclared,
}: {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  url: string;
  uploaded: boolean;
  embed: EmbedBinding | undefined;
  elementId?: string;
  interactive: boolean;
  editing: boolean;
  /** 先生が生徒の状態を見るだけで開くとき（role "reviewer"）。 */
  review?: EmbedReview;
  onDeclared?: (declared: EmbedOutputDecl[]) => void;
}) {
  const worksheets = useWorksheets();
  const answers = useAnswers();
  const role: EmbedRole = review
    ? "reviewer"
    : embedRole({
        interactive,
        editing,
        enabled: worksheets.enabled && answers.enabled,
        host: !!worksheets.host,
        readOnly: !!worksheets.readOnly,
      });
  const deckId = worksheets.deckId;
  const stateKey =
    deckId && worksheets.userId && isEmbedElementId(elementId)
      ? `${deckId}:${elementId}:${worksheets.userId}`
      : "";
  const stateWritable =
    role === "respondent" && embed?.keepState === true && !!stateKey;
  // 途中状態：回答者は本人の分をサーバーから読み、先生は review で受け取る。
  const [loadedState, setLoadedState] = useState<{
    key: string;
    state: string | null;
  } | null>(null);
  const state = review
    ? review.state
    : stateWritable && loadedState?.key === stateKey
      ? latestStates.has(stateKey)
        ? latestStates.get(stateKey)!
        : loadedState.state
      : null;
  const stateReady = !stateWritable || loadedState?.key === stateKey;
  const ctx: Context = {
    embed,
    role,
    worksheets,
    answers,
    review,
    stateWritable,
    state,
  };
  const ctxRef = useRef<Context>(ctx);
  ctxRef.current = ctx;
  const stateReadyRef = useRef(stateReady);
  stateReadyRef.current = stateReady;
  const elementIdRef = useRef(elementId);
  elementIdRef.current = elementId;
  const declaredRef = useRef(onDeclared);
  declaredRef.current = onDeclared;
  const [hello, setHello] = useState<EmbedOutputDecl[] | null>(null);
  const helloRef = useRef<EmbedOutputDecl[] | null>(null);
  const sentRef = useRef("");
  const [savedAt, setSavedAt] = useState(0);

  let origin = "";
  try {
    origin = new URL(url).origin;
  } catch {
    origin = "";
  }
  const target = uploaded ? "*" : origin;

  function post(message: Record<string, unknown>) {
    const frame = iframeRef.current?.contentWindow;
    if (frame && target) frame.postMessage(message, target);
  }
  function sendReady() {
    const decl = helloRef.current;
    if (!decl) return;
    // 本人の途中状態を読み終えるまで待つ（読み終えたら送る）。
    if (!stateReadyRef.current) return;
    const ctx = ctxRef.current;
    sentRef.current = JSON.stringify(buildReady(ctx, decl, false));
    post(buildReady(ctx, decl, true));
  }
  const postRef = useRef(post);
  postRef.current = post;
  const readyRef = useRef(sendReady);
  readyRef.current = sendReady;

  // 回答者本人の途中状態を読み込む（keepState が有効な要素だけ）。
  useEffect(() => {
    if (!interactive || !stateWritable || !stateKey || !deckId) return;
    if (latestStates.has(stateKey)) {
      setLoadedState({ key: stateKey, state: latestStates.get(stateKey)! });
      return;
    }
    let stopped = false;
    api<{ state: string | null }>(
      `/api/decks/${deckId}/embed-states/${encodeURIComponent(elementId!)}`,
    )
      .then((r) => (typeof r.state === "string" ? r.state : null))
      .catch(() => null)
      .then((value) => {
        if (stopped) return;
        if (!latestStates.has(stateKey)) latestStates.set(stateKey, value);
        setLoadedState({ key: stateKey, state: latestStates.get(stateKey)! });
      });
    return () => {
      stopped = true;
    };
  }, [interactive, stateWritable, stateKey, deckId, elementId]);
  // 読み終えたら、hello が届いていれば ready を送る（state を入れて）。
  useEffect(() => {
    if (stateReady && helloRef.current) readyRef.current();
  }, [stateReady, loadedState]);

  useEffect(() => {
    if (!interactive || !origin) return;
    helloRef.current = null;
    setHello(null);
    sentRef.current = "";
    const messages = new EmbedRateWindow(EMBED_MESSAGES_PER_MINUTE);
    const saves = new EmbedRateWindow(EMBED_SAVES_PER_MINUTE);
    const pending = new Map<string, { value: unknown; timer: number }>();
    const stateSaves = new EmbedRateWindow(EMBED_STATE_SAVES_PER_MINUTE_CLIENT);
    let pendingState: { state: string; key: string; deck: string; element: string } | null =
      null;
    let stateTimer = 0;
    let alive = true;
    const replyState = (reason: EmbedErrorReason) =>
      postRef.current({
        type: "vhslide-embed:error",
        version: EMBED_PROTOCOL_VERSION,
        key: "",
        target: "state",
        reason,
      });
    async function flushState() {
      window.clearTimeout(stateTimer);
      stateTimer = 0;
      const item = pendingState;
      pendingState = null;
      if (!item) return;
      if (!stateSaves.allow(Date.now())) {
        if (alive) replyState("rate-limited");
        return;
      }
      try {
        await api(
          `/api/decks/${item.deck}/embed-states/${encodeURIComponent(item.element)}`,
          { method: "POST", body: JSON.stringify({ state: item.state }) },
        );
        if (alive)
          postRef.current({
            type: "vhslide-embed:state-saved",
            version: EMBED_PROTOCOL_VERSION,
          });
      } catch (error) {
        const status = (error as { status?: number }).status;
        if (alive)
          replyState(
            status === 429
              ? "rate-limited"
              : status === 413
                ? "too-long"
                : "not-writable",
          );
      }
    }
    const reply = (key: string, reason: EmbedErrorReason) =>
      postRef.current({
        type: "vhslide-embed:error",
        version: EMBED_PROTOCOL_VERSION,
        key,
        reason,
      });

    async function save(key: string, value: unknown) {
      const ctx = ctxRef.current;
      if (ctx.role !== "respondent") return reply(key, "not-writable");
      const decl = declarationOf(ctx, helloRef.current, key);
      const targets = resolveTargets(ctx, key, decl);
      if (!decl || !targets.length) return reply(key, "not-linked");
      const open = targets.filter((t) => t.sheet.status === "open");
      if (!open.length) return reply(key, "not-writable");
      if (!saves.allow(Date.now())) return reply(key, "rate-limited");
      const ready: { sheetId: string; fieldId: string; value: unknown }[] = [];
      for (const { sheet, field } of open) {
        const converted = convertEmbedValue(sheet, field, decl.type, value);
        if (!converted.ok) return reply(key, converted.reason);
        let stored: unknown;
        if ("image" in converted) {
          try {
            const jpeg = await embedImageToAnswer(converted.image);
            const checked = checkFieldValue(sheet, field, jpeg);
            if (!checked.ok) return reply(key, checked.reason);
            stored = jpeg;
          } catch {
            return reply(key, "too-long");
          }
        } else stored = converted.value;
        ready.push({ sheetId: sheet.id, fieldId: field.id, value: stored });
      }
      if (!alive) return;
      // 変換の間に立場や受付状態が変わったら保存しない。
      const now = ctxRef.current;
      if (now.role !== "respondent") return reply(key, "not-writable");
      for (const item of ready) {
        const sheet = now.worksheets.sheets.find((s) => s.id === item.sheetId);
        if (!sheet || sheet.status !== "open" || now.worksheets.readOnly)
          return reply(key, "not-writable");
        now.answers.change("worksheet", item.sheetId, {
          [item.fieldId]: item.value,
        });
      }
      postRef.current({
        type: "vhslide-embed:saved",
        version: EMBED_PROTOCOL_VERSION,
        key,
      });
      setSavedAt(Date.now());
    }

    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current?.contentWindow;
      if (!frame || event.source !== frame) return;
      if (uploaded ? event.origin !== "null" : event.origin !== origin) return;
      const data = event.data as { type?: unknown } | null;
      if (
        !data ||
        typeof data !== "object" ||
        typeof data.type !== "string" ||
        !data.type.startsWith("vhslide-embed:") ||
        data.type === "vhslide-embed:snapshot"
      )
        return;
      if (!messages.allow(Date.now())) {
        const key = (data as { key?: unknown }).key;
        if (typeof key === "string" && key.length <= 40)
          reply(key, "rate-limited");
        return;
      }
      const helloMessage = parseEmbedHello(data);
      if (helloMessage) {
        helloRef.current = helloMessage.outputs;
        setHello(helloMessage.outputs);
        const ctx = ctxRef.current;
        if (
          declaredRef.current &&
          ctx.role === "host" &&
          JSON.stringify(ctx.embed?.declared ?? []) !==
            JSON.stringify(helloMessage.outputs)
        )
          declaredRef.current(helloMessage.outputs);
        readyRef.current();
        return;
      }
      const output = parseEmbedOutput(data);
      if (output) {
        if (!helloRef.current) return reply(output.key, "not-linked");
        const previous = pending.get(output.key);
        if (previous) window.clearTimeout(previous.timer);
        pending.set(output.key, {
          value: output.value,
          timer: window.setTimeout(() => {
            const item = pending.get(output.key);
            pending.delete(output.key);
            if (item && alive) void save(output.key, item.value);
          }, EMBED_COALESCE_MS),
        });
        return;
      }
      if (isEmbedStateSave(data)) {
        // 途中状態：keepState が有効で、ログイン済みの回答者本人のときだけ。
        // 先生が見ているとき（reviewer）・先生の画面・ゲストなどでは受け付けない。
        const ctx = ctxRef.current;
        if (!helloRef.current || !ctx.stateWritable || ctx.role !== "respondent")
          return replyState("not-writable");
        const state = (data as { state?: unknown }).state;
        if (typeof state !== "string") return replyState("type-mismatch");
        if (embedStateBytes(state) > EMBED_STATE_MAX_BYTES)
          return replyState("too-long");
        const deck = ctx.worksheets.deckId!;
        const key = `${deck}:${elementIdRef.current}:${ctx.worksheets.userId}`;
        // 戻ってきたときに最新を渡せるよう、送る前に控える。
        latestStates.set(key, state);
        pendingState = { state, key, deck, element: elementIdRef.current! };
        window.clearTimeout(stateTimer);
        stateTimer = window.setTimeout(
          () => void flushState(),
          EMBED_STATE_COALESCE_MS,
        );
        return;
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      for (const item of pending.values()) window.clearTimeout(item.timer);
      // ページを移るときは、まとめている途中状態をすぐ送る。
      if (pendingState) void flushState();
      alive = false;
    };
  }, [interactive, origin, uploaded, url, iframeRef]);

  // 結びつけ・受付状態・立場が変わったら、ready を送り直す（値の変化では送らない）。
  useEffect(() => {
    if (!helloRef.current) return;
    const next = JSON.stringify(
      buildReady(ctxRef.current, helloRef.current, false),
    );
    if (next !== sentRef.current) readyRef.current();
  });

  useEffect(() => {
    if (!savedAt) return;
    const timer = window.setTimeout(() => setSavedAt(0), 3000);
    return () => window.clearTimeout(timer);
  }, [savedAt]);

  return {
    hello,
    saved: savedAt > 0,
    role,
    keepsState: stateWritable,
  };
}
