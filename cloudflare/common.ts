import { SurveyError } from "../src/surveys.ts";
import { EditSlideError } from "../src/editSlides.ts";
import { FeedbackError } from "../src/feedback.ts";
import { WebbingError } from "../src/webbing.ts";
import { ThinkingError } from "../src/thinkingTools.ts";
import { GroupError } from "../src/groups.ts";
import { JoinRequestError } from "../src/joinRequests.ts";
import { UserAppError } from "../src/userApps.ts";
export interface Env {
  ASSETS: Fetcher;
  DIRECTORY: DurableObjectNamespace;
  ROOMS: DurableObjectNamespace;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_SCHOOL_CLIENT_ID?: string;
  GOOGLE_SCHOOL_DOMAIN?: string;
  /** Default wording mode of the students' screens: "normal" (unset) or "easy". */
  DEFAULT_DISPLAY_MODE?: string;
  /** `off` hides the introduction page for first-time visitors. */
  INTRO_PAGE?: string;
  PUBLIC_ORIGIN?: string;
  /** Verify-only stage 1 feature gate (`1` / `true`). Never set on production. */
  STAGE1_FEATURES?: string;
  /** Environment id for the first super-admin registration. Verify worker only. */
  STAGE1_ENV_ID?: string;
}
export interface User {
  id: string;
  name: string;
  email: string;
}
export interface Identity {
  user: User;
  session: string;
  expires: number;
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function insist(
  value: unknown,
  status: number,
  message: string,
): asserts value {
  if (!value) throw new HttpError(status, message);
}
export function rows<T>(
  sql: SqlStorage,
  query: string,
  ...args: SqlStorageValue[]
): T[] {
  return sql.exec(query, ...args).toArray() as unknown as T[];
}
export function one<T>(
  sql: SqlStorage,
  query: string,
  ...args: SqlStorageValue[]
): T | undefined {
  return rows<T>(sql, query, ...args)[0];
}
export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
export function failure(error: unknown) {
  const status =
    error instanceof HttpError ||
    error instanceof JoinRequestError ||
    error instanceof SurveyError ||
    error instanceof EditSlideError ||
    error instanceof FeedbackError ||
    error instanceof WebbingError ||
    error instanceof ThinkingError ||
    error instanceof GroupError ||
    error instanceof UserAppError
      ? error.status
      : error instanceof SyntaxError
        ? 400
        : 503;
  return json(
    {
      error:
        status < 500
          ? (error as Error).message
          : "クラウドで処理できませんでした。無料枠の上限・接続状況を確認し、JSONも保存してください。",
      ...((error as { code?: string }).code
        ? { code: (error as { code?: string }).code }
        : {}),
    },
    status,
  );
}
export async function body(request: Request, maximum: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      insist(
        length <= maximum,
        413,
        maximum >= 1_000_000
          ? `送信データは${Math.floor(maximum / 1_000_000)}MBまでです。`
          : `送信データは${Math.floor(maximum / 1_000)}KBまでです。`,
      );
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  const result = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    result.set(chunk, at);
    at += chunk.length;
  }
  return result;
}
export const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
export async function input(request: Request, maximum = 20_000) {
  return JSON.parse(text(await body(request, maximum)));
}
export const randomToken = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
export async function sha(value: string) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function mime(bytes: Uint8Array) {
  const head = [...bytes.subarray(0, 12)];
  if (head.slice(0, 8).join() === "137,80,78,71,13,10,26,10")
    return "image/png";
  if (head[0] === 255 && head[1] === 216 && head[2] === 255)
    return "image/jpeg";
  if (/^GIF8[79]a/.test(text(bytes.subarray(0, 6)))) return "image/gif";
  if (
    text(bytes.subarray(0, 4)) === "RIFF" &&
    text(bytes.subarray(8, 12)) === "WEBP"
  )
    return "image/webp";
}
export const directory = (env: Env) =>
  env.DIRECTORY.get(env.DIRECTORY.idFromName("directory-v1"));
export const room = (env: Env, id: string) =>
  env.ROOMS.get(env.ROOMS.idFromName(id));
export function internal(path: string, data?: unknown) {
  return new Request(
    `https://internal${path}`,
    data === undefined
      ? undefined
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
}
function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Reassemble chunked BLOB parts (stored split across rows) as base64. */
export function concatChunksToBase64(chunks: Uint8Array[]): string {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.length;
  }
  return bytesToBase64(all);
}

/**
 * Migration export (prototype): dump every table of a DO's SQLite with
 * rowids preserved. BLOB values are encoded as { $blob: base64 } so the
 * whole dump stays JSON-safe. Table order and row order are stable.
 */
export function dumpSqlTables(sql: SqlStorage): {
  schema: Record<string, string>;
  tables: Record<string, Record<string, unknown>[]>;
} {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const schema: Record<string, string> = {};
  const defs = [
    ...sql.exec<{ name: string; sql: string }>(
      // _cf_* tables are the runtime's own metadata (their key column is
      // not readable) and are never part of the app's data. The chunk
      // tables are storage-internal too: blob/asset bodies are attached
      // to the dump reassembled (blobData / assetData), and carrying the
      // chunks as rows as well would multiply the dump size and can push
      // the export over the isolate memory limit on real datasets.
      "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT IN ('blob_chunks', 'asset_chunks') ORDER BY name",
    ),
  ];
  for (const def of defs) schema[def.name] = def.sql;
  const names = defs.map((r) => r.name);
  for (const name of names) {
    const rows: Record<string, unknown>[] = [];
    for (const row of sql.exec<Record<string, SqlStorageValue>>(
      `SELECT rowid AS __rowid, * FROM "${name}" ORDER BY rowid`,
    )) {
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(row))
        out[key] =
          value instanceof ArrayBuffer
            ? { $blob: bytesToBase64(new Uint8Array(value)) }
            : ArrayBuffer.isView(value)
              ? {
                  $blob: bytesToBase64(
                    new Uint8Array(
                      value.buffer,
                      value.byteOffset,
                      value.byteLength,
                    ),
                  ),
                }
              : value;
      rows.push(out);
    }
    tables[name] = rows;
  }
  return { schema, tables };
}

export async function checked(response: Response) {
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new HttpError(
      response.status,
      data.error || "作品を保存できませんでした。",
    );
  }
  return response;
}
