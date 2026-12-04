// 埋め込みアプリ ↔ VHSlide の約束（プロトコル）第1版の、DOM に依存しない部分。
// 公開仕様は docs/embed-apps.md。ここには特定のアプリ・教科の知識を入れない。
//
// アプリ → VHSlide: vhslide-embed:hello / output / state-save
// VHSlide → アプリ: vhslide-embed:ready / saved / error
// 未知の type や新しい version は無視する（エラーにしない）。
import {
  EMBED_LABEL_MAX,
  EMBED_MAX_OUTPUTS,
  isEmbedOutputKey,
  parseEmbedDeclarations,
  type EmbedOutputDecl,
  type EmbedValueType,
} from "./embedBinding.ts";
import { drawingFlatSrc, validateDrawingValue } from "./drawingScene.ts";
import {
  parseWorksheetValues,
  type WorksheetDefinition,
  type WorksheetField,
} from "./worksheets.ts";

export const EMBED_PROTOCOL_VERSION = 1;
export const EMBED_ACCEPTS: readonly EmbedValueType[] = [
  "text",
  "image",
  "choice",
  "choices",
  "check",
  "order",
  "numbers",
];
/** 記述欄の上限（既存の parseWorksheetValues と同じ）。 */
export const EMBED_TEXT_MAX = 2000;
/** アプリから受け取る画像（変換前の data URL）の上限。 */
export const EMBED_IMAGE_INPUT_MAX = 2_000_000;
/** hello の大きさの上限（JSON にした文字数）。 */
export const EMBED_HELLO_MAX_CHARS = 20_000;
/** 同じ要素・同じ key の送信をまとめる時間。 */
export const EMBED_COALESCE_MS = 1000;
/** 要素ごとの1分あたりの受信メッセージ数の上限。 */
export const EMBED_MESSAGES_PER_MINUTE = 600;
/** 要素ごとの1分あたりの保存回数の上限（まとめた後の数）。 */
export const EMBED_SAVES_PER_MINUTE = 40;
/** 途中状態の上限（UTF-8 のバイト数。サーバーの EMBED_STATE_MAX_BYTES と同じ）。 */
export const EMBED_STATE_MAX = 65_536;
/** 途中状態の送信をまとめる時間（最後の値だけをサーバーへ送る）。 */
export const EMBED_STATE_COALESCE_MS = 2000;
/** 要素ごとの1分あたりの途中状態の保存回数の上限（まとめた後の数）。 */
export const EMBED_STATE_SAVES_PER_MINUTE_CLIENT = 30;

export type EmbedRole = "respondent" | "host" | "reviewer" | "viewer";
export type EmbedErrorReason =
  | "too-long"
  | "type-mismatch"
  | "not-writable"
  | "not-linked"
  | "rate-limited"
  | "invalid";

/** 値の種類ごとに、結びつけられる回答欄の種類。 */
export const EMBED_FIELD_KINDS: Record<
  EmbedValueType,
  readonly WorksheetField["kind"][]
> = {
  text: ["text"],
  image: ["drawing", "free"],
  choice: ["single"],
  choices: ["multiple"],
  check: ["checkbox"],
  order: ["order"],
  numbers: ["radar"],
};

export function embedTypeFitsField(
  type: EmbedValueType,
  field: Pick<WorksheetField, "kind">,
): boolean {
  return EMBED_FIELD_KINDS[type].includes(field.kind);
}

const TYPE_LABELS: Record<EmbedValueType, string> = {
  text: "文章",
  image: "画像",
  choice: "選択肢（1つ）",
  choices: "選択肢（複数）",
  check: "チェック",
  order: "並べ替え",
  numbers: "数値",
};
export function embedTypeLabel(type: EmbedValueType): string {
  return TYPE_LABELS[type];
}

/** 受け取ったメッセージが、この約束の形（type と version）を持つか。 */
function isMessage(
  data: unknown,
  type: string,
): data is Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const d = data as Record<string, unknown>;
  // version が無い・1 のものだけを扱う。新しい version は無視する。
  return (
    d.type === type &&
    (d.version === undefined || d.version === EMBED_PROTOCOL_VERSION)
  );
}

export type EmbedHello = {
  outputs: EmbedOutputDecl[];
  appName?: string;
  wantsState: boolean;
};
/** hello を読み取る。大きすぎる・形の違うものは null（無視する）。 */
export function parseEmbedHello(data: unknown): EmbedHello | null {
  if (!isMessage(data, "vhslide-embed:hello")) return null;
  let size = 0;
  try {
    size = JSON.stringify(data).length;
  } catch {
    return null;
  }
  if (size > EMBED_HELLO_MAX_CHARS) return null;
  const outputs = data.outputs;
  if (outputs !== undefined && !Array.isArray(outputs)) return null;
  if (Array.isArray(outputs) && outputs.length > EMBED_MAX_OUTPUTS * 5)
    return null;
  const app = data.app as { name?: unknown } | undefined;
  const appName =
    app && typeof app === "object" && typeof app.name === "string"
      ? app.name.trim().slice(0, EMBED_LABEL_MAX)
      : "";
  return {
    outputs: parseEmbedDeclarations(outputs ?? []),
    ...(appName ? { appName } : {}),
    wantsState: data.wantsState === true,
  };
}

export type EmbedOutputMessage = { key: string; value: unknown };
export function parseEmbedOutput(data: unknown): EmbedOutputMessage | null {
  if (!isMessage(data, "vhslide-embed:output")) return null;
  if (!isEmbedOutputKey(data.key) || !Object.hasOwn(data, "value")) return null;
  return { key: data.key, value: data.value };
}

export function isEmbedStateSave(data: unknown): boolean {
  return isMessage(data, "vhslide-embed:state-save");
}

/**
 * 見ている人の立場。保存できるのは回答者（ログイン済みでワークシートに
 * 回答できる生徒）だけ。先生（ホスト）の編集・発表・プレビューは host、
 * それ以外（未ログイン・読み取り専用・サムネイル）は viewer。
 */
export function embedRole(input: {
  interactive: boolean;
  editing: boolean;
  enabled: boolean;
  host: boolean;
  readOnly: boolean;
}): EmbedRole {
  if (input.editing || input.host) return "host";
  if (!input.interactive || !input.enabled || input.readOnly) return "viewer";
  return "respondent";
}

type Converted =
  | { ok: true; value: string | boolean | (number | null)[] | number[] }
  | { ok: true; image: string }
  | { ok: false; reason: EmbedErrorReason };

const IMAGE_INPUT = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

function indexOfOption(options: string[], text: string, taken: Set<number>) {
  for (let i = 0; i < options.length; i++)
    if (options[i] === text && !taken.has(i)) return i;
  return -1;
}

/**
 * アプリが送った値を、回答欄の保存値に変換する。切り詰めはせず、
 * 合わない値は理由を付けて拒否する。画像は data URL を確かめるだけで、
 * JPEG への変換は呼び出し側（ブラウザ）が行う（image を返す）。
 * 最後に既存の parseWorksheetValues で同じ規則の検証をかける。
 */
export function convertEmbedValue(
  sheet: WorksheetDefinition,
  field: WorksheetField,
  type: EmbedValueType,
  value: unknown,
): Converted {
  if (!embedTypeFitsField(type, field))
    return { ok: false, reason: "type-mismatch" };
  let out: string | boolean | (number | null)[] | number[];
  switch (type) {
    case "text":
      if (typeof value !== "string")
        return { ok: false, reason: "type-mismatch" };
      if (value.length > EMBED_TEXT_MAX)
        return { ok: false, reason: "too-long" };
      out = value;
      break;
    case "image":
      if (typeof value !== "string")
        return { ok: false, reason: "type-mismatch" };
      if (value === "") {
        out = "";
        break;
      }
      if (value.length > EMBED_IMAGE_INPUT_MAX)
        return { ok: false, reason: "too-long" };
      if (!IMAGE_INPUT.test(value)) return { ok: false, reason: "invalid" };
      return { ok: true, image: value };
    case "choice":
      if (value === null || value === "") {
        out = [];
        break;
      }
      if (typeof value !== "string")
        return { ok: false, reason: "type-mismatch" };
      {
        const at = indexOfOption(field.options, value, new Set());
        if (at < 0) return { ok: false, reason: "invalid" };
        out = [at];
      }
      break;
    case "choices":
    case "order": {
      if (!Array.isArray(value) || value.some((x) => typeof x !== "string"))
        return { ok: false, reason: "type-mismatch" };
      if (new Set(value).size !== value.length)
        return { ok: false, reason: "invalid" };
      const taken = new Set<number>();
      const indices: number[] = [];
      for (const text of value as string[]) {
        const at = indexOfOption(field.options, text, taken);
        if (at < 0) return { ok: false, reason: "invalid" };
        taken.add(at);
        indices.push(at);
      }
      // 並べ替えは、欄の選択肢すべてを1回ずつ並べたものだけ（空は未回答）。
      if (
        type === "order" &&
        indices.length &&
        indices.length !== field.options.length
      )
        return { ok: false, reason: "invalid" };
      out = indices;
      break;
    }
    case "check":
      if (typeof value !== "boolean")
        return { ok: false, reason: "type-mismatch" };
      out = value;
      break;
    case "numbers":
      if (
        !Array.isArray(value) ||
        value.some((n) => n !== null && typeof n !== "number")
      )
        return { ok: false, reason: "type-mismatch" };
      out = value as (number | null)[];
      break;
    default:
      return { ok: false, reason: "type-mismatch" };
  }
  return checkFieldValue(sheet, field, out);
}

/** 既存の parseWorksheetValues と同じ規則で、1つの欄の値を確かめる。 */
export function checkFieldValue(
  sheet: WorksheetDefinition,
  field: WorksheetField,
  value: string | boolean | (number | null)[] | number[],
): Converted {
  try {
    parseWorksheetValues(sheet, { [field.id]: value });
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (
    (field.kind === "drawing" || field.kind === "free") &&
    !validateDrawingValue(value)
  )
    return { ok: false, reason: "invalid" };
  return { ok: true, value };
}

/**
 * 保存済みの回答欄の値を、アプリへ返す形（送るときと同じ形）にする。
 * 読み取れない値は undefined（アプリには渡さない）。
 */
export function embedValueForApp(
  field: WorksheetField,
  type: EmbedValueType,
  stored: unknown,
): unknown {
  if (!embedTypeFitsField(type, field)) return undefined;
  switch (type) {
    case "text":
      return typeof stored === "string" ? stored : "";
    case "image":
      return typeof stored === "string" && stored
        ? drawingFlatSrc(stored) || ""
        : "";
    case "check":
      return stored === true;
    case "choice": {
      const i = Array.isArray(stored) ? stored[0] : undefined;
      return typeof i === "number" && field.options[i] !== undefined
        ? field.options[i]
        : null;
    }
    case "choices":
    case "order":
      return Array.isArray(stored)
        ? stored
            .filter(
              (i): i is number =>
                typeof i === "number" && field.options[i] !== undefined,
            )
            .map((i) => field.options[i])
        : [];
    case "numbers":
      return Array.isArray(stored) ? stored : [];
  }
}

/**
 * 頻度の上限：直近1分の件数を数える小さな窓。
 * allow() が false のときは受け付けない（rate-limited）。
 */
export class EmbedRateWindow {
  private times: number[] = [];
  constructor(private readonly limit: number) {}
  allow(now: number): boolean {
    while (this.times.length && now - this.times[0] >= 60_000)
      this.times.shift();
    if (this.times.length >= this.limit) return false;
    this.times.push(now);
    return true;
  }
}
