/**
 * Text-level normalization for pasted or file-delivered specs.
 * Repairs are conservative and mechanical (code fences, surrounding
 * prose, trailing commas, full-width quotes); every applied repair is
 * reported as a warning. Nothing is guessed or converted by meaning.
 */
import { LessonSpecError } from "./types";
import type { LessonError } from "./types";

export const MAX_SPEC_BYTES = 5_000_000;

export type NormalizedSpecText = {
  value: unknown;
  warnings: string[];
};

function looksTruncated(text: string): boolean {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") depth--;
  }
  return inString || depth > 0;
}

export function parseSpecText(raw: string): NormalizedSpecText {
  const warnings: string[] = [];
  let text = raw.trim();
  if (new TextEncoder().encode(text).length > MAX_SPEC_BYTES)
    throw new LessonSpecError([
      {
        code: "SPEC_TOO_LARGE",
        path: "",
        message: "スペックが大きすぎます（5MBまで）。",
        aiHint: "The spec text exceeds 5MB. Split the lesson or remove embedded data.",
      },
    ]);
  // Strip a surrounding code fence or prose: keep the outermost JSON
  // object only.
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first > 0 || (last >= 0 && last < text.length - 1)) {
    if (first >= 0 && last > first) {
      text = text.slice(first, last + 1);
      warnings.push("JSONの前後にあった文章やコードフェンスを取り除きました。");
    }
  }
  const attempts: { label: string; apply: (t: string) => string }[] = [
    { label: "", apply: (t) => t },
    {
      label: "末尾のカンマを取り除きました。",
      apply: (t) => t.replace(/,\s*([}\]])/g, "$1"),
    },
    {
      label: "全角の引用符を半角に直しました。",
      apply: (t) =>
        t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"),
    },
    {
      label: "末尾のカンマを取り除き、全角の引用符を半角に直しました。",
      apply: (t) =>
        t
          .replace(/,\s*([}\]])/g, "$1")
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'"),
    },
  ];
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const value: unknown = JSON.parse(attempt.apply(text));
      if (attempt.label) warnings.push(attempt.label);
      return { value, warnings };
    } catch (error) {
      lastError = error;
    }
  }
  const truncated = looksTruncated(text);
  const error: LessonError = truncated
    ? {
        code: "OUTPUT_TRUNCATED",
        path: "",
        message:
          "文章の末尾が途中で切れているようです。ファイル全体をもう一度出力してもらってください。",
        aiHint:
          "The JSON appears truncated (unbalanced braces or an unterminated string). Output the complete file again without shortening it.",
      }
    : {
        code: "SPEC_PARSE_ERROR",
        path: "",
        message: "JSONとして読み取れませんでした。",
        actual: lastError instanceof Error ? lastError.message : undefined,
        aiHint:
          "The text is not valid JSON. Output strict JSON only: double quotes, no trailing commas, no comments.",
      };
  throw new LessonSpecError([error]);
}

/** Stable stringify (sorted keys) used for hashing and comparisons. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object")
    return JSON.stringify(value) ?? "null";
  if (Array.isArray(value))
    return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
    .join(",")}}`;
}

/** FNV-1a 64-bit, returned as 16 hex chars. Deterministic across
 * environments; used for IDs, not for security. */
export function fnv1a64(text: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    hash ^= BigInt(code & 0xff);
    hash = (hash * prime) & mask;
    hash ^= BigInt((code >> 8) & 0xff);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

export function specSeed(spec: unknown): string {
  return fnv1a64(canonicalJson(spec));
}

/**
 * A UUID-shaped deterministic id from a text seed. The app's parsers
 * require deck/worksheet references to be 36-char hex-and-dash ids,
 * so deterministic ids must take exactly that shape.
 */
export function deterministicUuid(seedText: string): string {
  const hex = fnv1a64(`${seedText}#a`) + fnv1a64(`${seedText}#b`);
  const chars = hex.split("");
  chars[12] = "4"; // version nibble
  chars[16] = "8"; // variant nibble (8/9/a/b)
  const s = chars.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}
