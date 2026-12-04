// スライドに埋め込むWebアプリの参照。URLだけを持つので、作品のコピーや
// JSONの読み込みでもそのまま持ち運べる（サーバー側の状態は持たない）。
// poster は、橋渡しスクリプトを入れた自作アプリが「自分の画面」を撮って
// 渡してきたサムネイル画像（JPEG の data URL）。サムネイル表示では
// アプリ本体を読み込まず、この画像だけを出す。
//
// outputs / declared / keepState は「アプリの結果を回答欄へ保存する」
// 約束（docs/embed-apps.md）のための任意キー。アプリの名前や内容には
// 依存せず、アプリが宣言した出力の key と回答欄を結びつけるだけ。
export type EmbedBinding = {
  url: string;
  poster?: string;
  /** アプリの出力と、保存先の回答欄の結びつけ。無ければ何も保存しない。 */
  outputs?: EmbedOutputLink[];
  /** 編集画面でアプリが宣言した出力の控え（アプリを起動せずにサイドバーへ出すため）。 */
  declared?: EmbedOutputDecl[];
  /** 生徒ごとのアプリの途中状態を保存するか（第2段階。既定 false）。 */
  keepState?: boolean;
};
export type EmbedValueType =
  "text" | "image" | "choice" | "choices" | "check" | "order" | "numbers";
export type EmbedOutputLink = {
  key: string;
  deckId: string;
  worksheetId: string;
  fieldId: string;
};
export type EmbedOutputDecl = {
  key: string;
  label: string;
  type: EmbedValueType;
};

export const EMBED_VALUE_TYPES: readonly EmbedValueType[] = [
  "text",
  "image",
  "choice",
  "choices",
  "check",
  "order",
  "numbers",
];
/** 1つのアプリが宣言できる出力の数。 */
export const EMBED_MAX_OUTPUTS = 10;
/** 出力の表示名の最大文字数。 */
export const EMBED_LABEL_MAX = 60;
/** 結びつけの最大数（同じ出力を複数の欄に結びつけてよいので出力数より多め）。 */
export const EMBED_MAX_LINKS = 20;
const OUTPUT_KEY = /^[A-Za-z0-9_-]{1,40}$/;
const UUID = /^[a-f0-9-]{36}$/;
const FIELD_ID = /^[a-zA-Z0-9_-]{1,60}$/;

export function isEmbedOutputKey(value: unknown): value is string {
  return typeof value === "string" && OUTPUT_KEY.test(value);
}
export function isEmbedValueType(value: unknown): value is EmbedValueType {
  return (
    typeof value === "string" &&
    (EMBED_VALUE_TYPES as readonly string[]).includes(value)
  );
}

/** 出力の宣言を1件ずつ確かめる。形の合わない宣言・重複した key は外す。 */
export function parseEmbedDeclarations(value: unknown): EmbedOutputDecl[] {
  if (!Array.isArray(value)) return [];
  const result: EmbedOutputDecl[] = [];
  for (const item of value) {
    if (result.length >= EMBED_MAX_OUTPUTS) break;
    const d = item as Partial<EmbedOutputDecl> | null;
    if (
      !d ||
      typeof d !== "object" ||
      !isEmbedOutputKey(d.key) ||
      !isEmbedValueType(d.type) ||
      result.some((x) => x.key === d.key)
    )
      continue;
    const label =
      typeof d.label === "string" && d.label.trim()
        ? d.label.trim().slice(0, EMBED_LABEL_MAX)
        : d.key;
    result.push({ key: d.key, label, type: d.type });
  }
  return result;
}

/**
 * 結びつけを1件ずつ確かめる。形の合わない結びつけは無視する（そのアプリの
 * 結果を保存しないだけで、作品は開ける。ODN 決定 2026-12-04）。
 * 1つの欄に結びつけられるのは1つの出力だけなので、同じ欄への2件目以降も外す。
 * 結びつけ先の欄が実在するかは、保存するときに確かめる。
 */
export function parseEmbedOutputs(value: unknown): EmbedOutputLink[] {
  if (!Array.isArray(value)) return [];
  const result: EmbedOutputLink[] = [];
  for (const item of value) {
    if (result.length >= EMBED_MAX_LINKS) break;
    const l = item as Partial<EmbedOutputLink> | null;
    if (
      !l ||
      typeof l !== "object" ||
      !isEmbedOutputKey(l.key) ||
      typeof l.deckId !== "string" ||
      !UUID.test(l.deckId) ||
      typeof l.worksheetId !== "string" ||
      !UUID.test(l.worksheetId) ||
      typeof l.fieldId !== "string" ||
      !FIELD_ID.test(l.fieldId) ||
      result.some(
        (x) =>
          x.deckId === l.deckId &&
          x.worksheetId === l.worksheetId &&
          x.fieldId === l.fieldId,
      )
    )
      continue;
    result.push({
      key: l.key,
      deckId: l.deckId,
      worksheetId: l.worksheetId,
      fieldId: l.fieldId,
    });
  }
  return result;
}

/** サムネイル画像を受け入れる最大の長さ（data URL の文字数）。 */
export const EMBED_POSTER_MAX_CHARS = 540_000;
const POSTER_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

const EMBED_ERROR = "埋め込むアプリのURLが正しくありません。";

/** http/https のURLだけを許可し、正規化して返す。 */
export function normalizeEmbedUrl(raw: string): string {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text || text.length > 2048) throw new Error(EMBED_ERROR);
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(EMBED_ERROR);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(EMBED_ERROR);
  return url.toString();
}

export function parseEmbedBinding(value: unknown): EmbedBinding {
  const v = value as EmbedBinding;
  if (!v || typeof v.url !== "string") throw new Error(EMBED_ERROR);
  const binding: EmbedBinding = { url: normalizeEmbedUrl(v.url) };
  if (v.poster !== undefined) {
    if (
      typeof v.poster !== "string" ||
      v.poster.length > EMBED_POSTER_MAX_CHARS ||
      !POSTER_PATTERN.test(v.poster)
    )
      throw new Error(EMBED_ERROR);
    binding.poster = v.poster;
  }
  // 結びつけ・宣言・途中状態の設定は、不正なものを外すだけで作品全体は
  // エラーにしない（形の不正な結びつけのアプリは保存しないだけ）。
  const outputs = parseEmbedOutputs(v.outputs);
  if (outputs.length) binding.outputs = outputs;
  const declared = parseEmbedDeclarations(v.declared);
  if (declared.length) binding.declared = declared;
  if (v.keepState === true) binding.keepState = true;
  return binding;
}

/** 橋渡しスクリプトから届いた画像が、保存できる形式かどうか。 */
export function isEmbedPoster(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= EMBED_POSTER_MAX_CHARS &&
    POSTER_PATTERN.test(value)
  );
}

/** 表示用の短い名前（ホスト名）。解釈できない場合は空文字。 */
export function embedHostName(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}
