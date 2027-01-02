/** The operators' data export (`/api/stage1/operators/migration-export`),
 * shared by both servers. The Cloudflare layout (one directory database
 * plus one room database per work) is the wire format: import.mjs and the
 * operations page read it. Only the storage access differs per server. */
import { toBase64 } from "./sharedDeck.ts";

export const MIGRATION_EXPORT_PATH = "/api/stage1/operators/migration-export";

/** Base tables of the Cloudflare directory database. */
export const directoryBaseSchema = `
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS decks (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, updated INTEGER NOT NULL, status TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS members (deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(deck,user_id));
      CREATE TABLE IF NOT EXISTS grants (deck TEXT NOT NULL, user_id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(deck,user_id), FOREIGN KEY(deck,user_id) REFERENCES members(deck,user_id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS recipients (deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, email TEXT NOT NULL, value TEXT NOT NULL, rank INTEGER NOT NULL, user_id TEXT, PRIMARY KEY(deck,email));
      CREATE INDEX IF NOT EXISTS recipients_email ON recipients(email);
      CREATE TABLE IF NOT EXISTS invites (hash TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS assets (id TEXT PRIMARY KEY, deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, owner TEXT NOT NULL, bytes INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS blobs (owner TEXT NOT NULL, hash TEXT NOT NULL, bytes INTEGER NOT NULL, mime TEXT NOT NULL, PRIMARY KEY(owner,hash));
      CREATE TABLE IF NOT EXISTS blob_chunks (owner TEXT NOT NULL, hash TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(owner,hash,part));
      CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
      CREATE INDEX IF NOT EXISTS assets_owner ON assets(owner);
      CREATE TABLE IF NOT EXISTS work_trash(deck TEXT PRIMARY KEY, created INTEGER NOT NULL, purging INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS rates (id TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
    `;
/** Added to the directory's `assets` after creation. */
export const assetHashMigration = "ALTER TABLE assets ADD COLUMN hash TEXT";

/** Base tables of a Cloudflare room database (one per work). */
export const roomBaseSchema = `
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS snapshot (part INTEGER PRIMARY KEY, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS updates (seq INTEGER PRIMARY KEY AUTOINCREMENT, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, slide TEXT NOT NULL, author TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS assets (id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS asset_chunks (asset TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(asset,part));
    `;
/** Added to a room's `comments` after creation. */
export const commentColumnMigrations = [
  ["color", "TEXT NOT NULL DEFAULT '#fff0a6'"],
  ["w", "REAL NOT NULL DEFAULT 0.24"],
  ["h", "REAL NOT NULL DEFAULT 0.30"],
] as const;

/** Size of one `snapshot` part. */
export const SNAPSHOT_CHUNK = 64 * 1024;

export type TableDefinition = { name: string; sql: string };
export type TableRow = Record<string, unknown>;
export type TableDump = {
  schema: Record<string, string>;
  tables: Record<string, TableRow[]>;
};

/** BLOB values become { $blob: base64 } so the whole dump stays JSON-safe. */
function jsonSafeRow(row: TableRow): TableRow {
  const out: TableRow = {};
  for (const [key, value] of Object.entries(row))
    out[key] =
      value instanceof ArrayBuffer
        ? { $blob: toBase64(new Uint8Array(value)) }
        : ArrayBuffer.isView(value)
          ? {
              $blob: toBase64(
                new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
              ),
            }
          : value;
  return out;
}

/** Dump tables in the given order; rows carry their rowid as `__rowid`. */
export function dumpTables(
  definitions: TableDefinition[],
  rowsOf: (table: string) => Iterable<TableRow>,
): TableDump {
  const dump: TableDump = { schema: {}, tables: {} };
  for (const { name, sql } of definitions) {
    dump.schema[name] = sql;
    dump.tables[name] = Array.from(rowsOf(name), jsonSafeRow);
  }
  return dump;
}

export type ExportPart =
  | { kind: "manifest" }
  | { kind: "directory" }
  | { kind: "blob"; key: string; owner: string; hash: string }
  | { kind: "deck"; deckId: string }
  | { kind: "deckAsset"; deckId: string; assetId: string }
  | { kind: "unknown"; message: string };

/** Which part a request path asks for (`unknown` is answered with 404). */
export function parseExportPath(path: string): ExportPart {
  const noPhoto = { kind: "unknown", message: "写真が見つかりません。" } as const;
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  };
  const rest = path.slice(MIGRATION_EXPORT_PATH.length);
  if (rest === "") return { kind: "manifest" };
  if (rest === "/directory") return { kind: "directory" };
  const blob = /^\/blobs\/(.+)$/.exec(rest);
  if (blob) {
    const key = decode(blob[1]);
    const slash = key?.lastIndexOf("/") ?? -1;
    if (key === null || slash <= 0) return noPhoto;
    return {
      kind: "blob",
      key,
      owner: key.slice(0, slash),
      hash: key.slice(slash + 1),
    };
  }
  const deck = /^\/decks\/([a-f0-9-]{36})$/.exec(rest);
  if (deck) return { kind: "deck", deckId: deck[1] };
  const asset = /^\/decks\/([a-f0-9-]{36})\/assets\/(.+)$/.exec(rest);
  if (asset) {
    const assetId = decode(asset[2]);
    return assetId === null
      ? noPhoto
      : { kind: "deckAsset", deckId: asset[1], assetId };
  }
  return { kind: "unknown", message: "書き出しのパスが違います。" };
}

/** The response bodies. A work's part is assembled as text by the
 * Cloudflare directory, so `deckPartText` takes the serialized room. */
export const manifestPart = (deckIds: string[]) => ({
  version: 2,
  exportedAt: Date.now(),
  deckIds,
});
export const directoryPart = (directory: TableDump, blobKeys: string[]) => ({
  version: 2,
  part: "directory",
  directory,
  blobKeys,
});
export const blobPart = (key: string, data: string) => ({
  version: 2,
  part: "blob",
  key,
  data,
});
export const deckPartText = (deckId: string, roomText: string) =>
  `{"version":2,"part":"deck","deckId":"${deckId}","room":${roomText}}`;
export const deckAssetPart = (
  deckId: string,
  assetId: string,
  data: string,
) => ({ version: 2, part: "deckAsset", deckId, assetId, data });
