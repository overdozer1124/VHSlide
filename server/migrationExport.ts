import { DatabaseSync } from "node:sqlite";
import { historySchema } from "../src/historyStore.ts";
import { pendingAssetSchema } from "../src/mediaVisibility.ts";
import { revisionSchema } from "../src/backupProtocol.ts";
import { toBase64 } from "../src/sharedDeck.ts";
import {
  assetHashMigration,
  blobPart,
  commentColumnMigrations,
  deckAssetPart,
  deckPartText,
  directoryBaseSchema,
  directoryPart,
  dumpTables,
  manifestPart,
  parseExportPath,
  roomBaseSchema,
  SNAPSHOT_CHUNK,
} from "../src/migrationExport.ts";
import type { TableDefinition, TableRow } from "../src/migrationExport.ts";

const definitionsQuery =
  "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name";

/** Table definitions as the Cloudflare databases hold them. */
function cloudflareDefinitions(schema: string): TableDefinition[] {
  const template = new DatabaseSync(":memory:");
  try {
    template.exec(schema);
    return template
      .prepare(definitionsQuery)
      .all() as unknown as TableDefinition[];
  } finally {
    template.close();
  }
}

// This server keeps everything in one database. In the export, these tables
// belong to each work's part…
const WORK_TABLES = [
  "comments",
  "updates",
  "pending_asset_access",
  "work_history",
  "work_history_parts",
];
// …these have no counterpart (restore_jobs is carried by decks.status)…
const NODE_ONLY_TABLES = ["restore_jobs", "restore_uploads"];
// …and these have a different shape over there.
const RESHAPED_TABLES = ["decks", "assets", "work_trash", "rates"];

/** The export parts read from this server's database and photo storage.
 * `read` returns a photo's bytes, or null when they are missing. */
export function migrationExport(
  db: DatabaseSync,
  read: (key: string) => Promise<Uint8Array | null>,
  blobKey: (hash: string) => string,
) {
  const reshaped = cloudflareDefinitions(
    `${directoryBaseSchema};${assetHashMigration};`,
  ).filter((table) => RESHAPED_TABLES.includes(table.name));
  const roomDefinitions = cloudflareDefinitions(
    [
      roomBaseSchema,
      pendingAssetSchema,
      historySchema,
      revisionSchema("room"),
      ...commentColumnMigrations.map(
        ([name, type]) => `ALTER TABLE comments ADD COLUMN ${name} ${type}`,
      ),
    ].join(";"),
  ).filter((table) => table.name !== "asset_chunks");
  const rows = (query: string, ...args: string[]) =>
    db.prepare(query).all(...args) as TableRow[];

  function directory() {
    const own = (
      db.prepare(definitionsQuery).all() as unknown as TableDefinition[]
    ).filter(
      ({ name }) =>
        !WORK_TABLES.includes(name) &&
        !NODE_ONLY_TABLES.includes(name) &&
        !RESHAPED_TABLES.includes(name),
    );
    const definitions = [...own, ...reshaped].sort((a, b) =>
      a.name < b.name ? -1 : 1,
    );
    return dumpTables(definitions, (table) => {
      if (table === "decks")
        return rows(
          "SELECT rowid AS __rowid,id,owner,title,updated,CASE WHEN EXISTS(SELECT 1 FROM restore_jobs WHERE deck=decks.id) THEN 'restoring' ELSE 'ready' END AS status FROM decks ORDER BY rowid",
        );
      if (table === "assets")
        return rows(
          "SELECT rowid AS __rowid,id,deck,owner,bytes,hash FROM assets ORDER BY rowid",
        );
      // Rate limits live in this server's memory, never in its database.
      if (table === "rates") return [];
      return rows(`SELECT rowid AS __rowid, * FROM "${table}" ORDER BY rowid`);
    });
  }

  function work(deckId: string, state: Uint8Array) {
    const dump = dumpTables(roomDefinitions, (table) => {
      switch (table) {
        case "meta":
          return [{ __rowid: 1, key: "id", value: deckId }];
        case "snapshot": {
          const parts: TableRow[] = [];
          for (let i = 0; i < state.length; i += SNAPSHOT_CHUNK) {
            const part = i / SNAPSHOT_CHUNK;
            parts.push({
              __rowid: part,
              part,
              data: state.subarray(i, i + SNAPSHOT_CHUNK),
            });
          }
          return parts;
        }
        case "updates":
          return rows(
            "SELECT rowid AS __rowid,seq,data FROM updates WHERE deck=? ORDER BY seq",
            deckId,
          );
        case "comments":
          return rows(
            "SELECT rowid AS __rowid,id,slide,author,name,text,x,y,created,color,w,h FROM comments WHERE deck=? ORDER BY rowid",
            deckId,
          );
        case "assets":
          return rows(
            "SELECT rowid AS __rowid,id,mime,bytes FROM assets WHERE deck=? ORDER BY rowid",
            deckId,
          );
        case "pending_asset_access":
          return rows(
            "SELECT rowid AS __rowid,* FROM pending_asset_access WHERE asset IN (SELECT id FROM assets WHERE deck=?) ORDER BY rowid",
            deckId,
          );
        case "work_history":
          return rows(
            "SELECT rowid AS __rowid,* FROM work_history WHERE deck=? ORDER BY rowid",
            deckId,
          );
        case "work_history_parts":
          return rows(
            "SELECT rowid AS __rowid,* FROM work_history_parts WHERE id IN (SELECT id FROM work_history WHERE deck=?) ORDER BY rowid",
            deckId,
          );
        // This server keeps one counter per work; the directory carries it.
        case "backup_revisions":
          return [];
        default:
          throw new Error(`書き出しの対応が未定義の表です: ${table}`);
      }
    });
    // Shared photos travel as the directory's blobs; only photos stored
    // under their own id (from before deduplication) are listed here.
    const assetIds = rows(
      "SELECT id FROM assets WHERE deck=? AND hash IS NULL ORDER BY id",
      deckId,
    ).map((asset) => asset.id as string);
    return { ...dump, assetIds };
  }

  type Answer = { status: number; text: string };
  const ok = (value: unknown): Answer => ({
    status: 200,
    text: JSON.stringify(value),
  });
  const missing = (error: string): Answer => ({
    status: 404,
    text: JSON.stringify({ error }),
  });

  /** Answer one export request. The caller has checked the operator. */
  return async function answer(path: string): Promise<Answer> {
    const part = parseExportPath(path);
    switch (part.kind) {
      case "manifest":
        return ok(
          manifestPart(
            rows("SELECT id FROM decks ORDER BY id").map((d) => d.id as string),
          ),
        );
      case "directory":
        return ok(
          directoryPart(
            directory(),
            rows("SELECT owner,hash FROM blobs ORDER BY owner,hash").map(
              (blob) => `${blob.owner}/${blob.hash}`,
            ),
          ),
        );
      case "blob": {
        const known = db
          .prepare("SELECT hash FROM blobs WHERE owner=? AND hash=?")
          .get(part.owner, part.hash);
        const bytes = known ? await read(blobKey(part.hash)) : null;
        return bytes
          ? ok(blobPart(part.key, toBase64(bytes)))
          : missing("写真が見つかりません。");
      }
      case "deck": {
        const deck = db
          .prepare("SELECT state FROM decks WHERE id=?")
          .get(part.deckId) as { state: Uint8Array } | undefined;
        return deck
          ? {
              status: 200,
              text: deckPartText(
                part.deckId,
                JSON.stringify(work(part.deckId, deck.state)),
              ),
            }
          : missing("作品が見つかりません。");
      }
      case "deckAsset": {
        if (!db.prepare("SELECT id FROM decks WHERE id=?").get(part.deckId))
          return missing("作品が見つかりません。");
        const known = db
          .prepare(
            "SELECT id FROM assets WHERE id=? AND deck=? AND hash IS NULL",
          )
          .get(part.assetId, part.deckId);
        const bytes = known ? await read(part.assetId) : null;
        return bytes
          ? ok(deckAssetPart(part.deckId, part.assetId, toBase64(bytes)))
          : missing("アセットが見つかりません。");
      }
      default:
        return missing(part.message);
    }
  };
}
