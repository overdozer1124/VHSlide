// VHSlide migration import (prototype, v2 with the schema mapping layer).
// Loads a migration-export JSON (produced by the operator export route)
// into a FRESH Node-side vhslide.sqlite, preserving rowids.
//
// Known Cloudflare -> Node differences handled here (found by schema-diff):
// - Directory blob_chunks / room asset_chunks: bodies arrive reassembled
//   (blobData / assetData in the export) and become files in <data>/assets/.
// - Directory `rates` (rate-limit state) and room `meta` (live follow
//   state) are operational, not data: skipped.
// - Room `snapshot` parts concatenate into the Node `decks.state` column;
//   room `updates` rows gain the deck column (seq preserved).
// - Room `comments` rows gain the deck column.
// - Room `assets` rows become Node directory-style `assets` rows
//   (deck + owner filled from the deck, hash NULL = body addressed by id),
//   unless a directory row with the same id already covers the asset.
// - Directory `assets` gains `mime` (from its blob, or from the room asset
//   for legacy per-deck copies). CF `decks.status` has no Node counterpart
//   and is dropped (non-"ready" decks are reported).
// - `feature_versions` counters are restored after all inserts: the
//   target's fv_* triggers recreate rows while feature tables load.
//
// Usage: node import.mjs <export.json|export-dir> <target.sqlite>
// The export is either a single version-1 JSON (directory + all rooms in
// one file) or a directory of version-2 parts as fetched by
// download.mjs: manifest.json, directory.json and decks/<deckId>.json.
// The target DB must already carry the app schema (boot the Node app once
// on its DATA_DIR), must be empty of decks/users, and the app must be stopped.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";

const [exportPath, targetPath] = process.argv.slice(2);
if (!exportPath || !targetPath) {
  console.error("usage: node import.mjs <export.json|export-dir> <target.sqlite>");
  process.exit(2);
}
function loadExport(path) {
  if (statSync(path).isDirectory()) {
    const manifest = JSON.parse(readFileSync(join(path, "manifest.json"), "utf8"));
    if (manifest.version !== 2 || !Array.isArray(manifest.deckIds))
      throw new Error("not a version-2 parts directory (manifest.json)");
    const directoryPart = JSON.parse(
      readFileSync(join(path, "directory.json"), "utf8"),
    );
    if (directoryPart.version !== 2 || directoryPart.part !== "directory")
      throw new Error("directory.json is not a version-2 directory part");
    const rooms = {};
    for (const deckId of manifest.deckIds) {
      const part = JSON.parse(
        readFileSync(join(path, "decks", `${deckId}.json`), "utf8"),
      );
      if (part.version !== 2 || part.part !== "deck" || part.deckId !== deckId)
        throw new Error(`decks/${deckId}.json is not its version-2 deck part`);
      rooms[deckId] = part.room;
    }
    return { directory: directoryPart.directory, rooms };
  }
  const single = JSON.parse(readFileSync(path, "utf8"));
  if (single.version !== 1 || !single.directory?.tables || !single.rooms)
    throw new Error("not a version-1 migration export");
  return single;
}
const dump = loadExport(exportPath);

const assetsDir = join(dirname(targetPath), "assets");
mkdirSync(assetsDir, { recursive: true });
const db = new DatabaseSync(targetPath);
const decode = (v) =>
  v && typeof v === "object" && typeof v.$blob === "string"
    ? Buffer.from(v.$blob, "base64")
    : v;

const known = new Set(
  db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
    )
    .all()
    .map((r) => r.name),
);
// Tables the app creates lazily on first use (CREATE TABLE IF NOT EXISTS
// in the shared source) may not exist yet in a fresh target that never
// used the feature. Create them with the app's own DDL so their export
// rows have somewhere to land. Any other missing table stays a loud
// error: it means a schema difference nobody has reviewed.
const LAZY_TABLES = {
  // src/responseGallery.ts (both runtimes use this exact DDL).
  response_gallery:
    "CREATE TABLE IF NOT EXISTS response_gallery(deck TEXT PRIMARY KEY REFERENCES decks(id) ON DELETE CASCADE,slide TEXT NOT NULL,config TEXT NOT NULL,snapshot TEXT NOT NULL)",
};
for (const [table, ddl] of Object.entries(LAZY_TABLES)) {
  if (known.has(table)) continue;
  const inExport =
    (dump.directory.tables[table]?.length ?? 0) > 0 ||
    Object.values(dump.rooms).some((r) => (r.tables[table]?.length ?? 0) > 0);
  if (!inExport) continue;
  db.exec(ddl);
  known.add(table);
}
// Same laziness, one level down: several columns exist in the source
// only because a feature module's ALTER TABLE migration ran there
// (webbing grouped/creator/grp, edit-slide base_kind/mode, ...). A fresh
// target has not run them yet. Add any column the export carries but
// the target lacks, with the type the export's own values imply — the
// app's migrations check for the column before adding it, so a column
// added here is simply seen as already migrated.
function addMissingColumns(table, rows) {
  if (!known.has(table) || rows.length === 0) return;
  const have = new Set(
    db.prepare(`PRAGMA table_info("${table}")`).all().map((r) => r.name),
  );
  const keys = new Set();
  for (const row of rows) for (const k of Object.keys(row)) keys.add(k);
  keys.delete("__rowid");
  for (const key of keys) {
    if (have.has(key)) continue;
    let type = "TEXT";
    let sawNumber = false;
    let sawString = false;
    let sawBlob = false;
    for (const row of rows) {
      const v = row[key];
      if (v === null || v === undefined) continue;
      if (typeof v === "number") sawNumber = true;
      else if (typeof v === "string") sawString = true;
      else if (typeof v === "object" && typeof v.$blob === "string") sawBlob = true;
    }
    if (sawBlob) type = "BLOB";
    else if (sawNumber && !sawString) type = "INTEGER";
    db.exec(`ALTER TABLE "${table}" ADD COLUMN "${key}" ${type}`);
    console.log(`schema: added missing column ${table}.${key} ${type}`);
  }
}
for (const [table, rows] of Object.entries(dump.directory.tables))
  addMissingColumns(table, rows);
for (const room of Object.values(dump.rooms))
  for (const [table, rows] of Object.entries(room.tables))
    addMissingColumns(table, rows);
const existing = db
  .prepare("SELECT (SELECT COUNT(*) FROM users) + (SELECT COUNT(*) FROM decks) AS n")
  .get();
if (Number(existing.n) !== 0)
  throw new Error("target database is not empty; refusing to import");

const inserted = new Map();
// Directory rows keep their rowids (single source; members/recipients
// ordering depends on them). Room rows must NOT keep rowids or seqs:
// every room is its own database, so they collide in the merged Node
// database. Their primary keys are natural (UUIDs, deck-scoped pairs),
// and updates only need their relative order, which insertion order
// (dump order = seq order) preserves.
function insert(table, row, { keepRowid = true, drop = [] } = {}) {
  if (!known.has(table)) throw new Error(`table ${table} missing in target schema`);
  const cols = Object.keys(row).filter(
    (k) => k !== "__rowid" && !drop.includes(k),
  );
  const head = keepRowid ? "(rowid, " : "(";
  const marks = keepRowid ? ["?", ...cols.map(() => "?")] : cols.map(() => "?");
  const sql = `INSERT INTO "${table}" ${head}${cols.map((c) => `"${c}"`).join(",")}) VALUES (${marks.join(",")})`;
  const values = cols.map((c) => decode(row[c]));
  db.prepare(sql).run(...(keepRowid ? [row.__rowid, ...values] : values));
  inserted.set(table, (inserted.get(table) ?? 0) + 1);
}
function writeBodyFile(key, base64, expectedBytes, label) {
  const bytes = Buffer.from(base64, "base64");
  if (expectedBytes !== undefined && bytes.length !== expectedBytes)
    throw new Error(`${label}: body length ${bytes.length} != recorded ${expectedBytes}`);
  writeFileSync(join(assetsDir, key), bytes, { flag: "wx" });
}

const warnings = [];
const dirTables = dump.directory.tables;
const deckOwner = new Map((dirTables.decks ?? []).map((d) => [d.id, d.owner]));
const blobMime = new Map(
  (dirTables.blobs ?? []).map((b) => [`${b.owner}/${b.hash}`, b.mime]),
);
const directoryAssetIds = new Set((dirTables.assets ?? []).map((a) => a.id));

// Synthesize each deck's base state from its room snapshot parts.
const stateByDeck = new Map();
for (const [deckId, room] of Object.entries(dump.rooms)) {
  const parts = [...(room.tables.snapshot ?? [])].sort((a, b) => a.part - b.part);
  stateByDeck.set(
    deckId,
    parts.length
      ? Buffer.concat(parts.map((p) => decode(p.data)))
      : Buffer.from([0, 0]), // Y.encodeStateAsUpdate of an empty doc
  );
}

// backup_revisions lives in BOTH the directory and every room (deck
// revision counters, keyed by deck id): merged by id below, never
// inserted per source. Any OTHER table holding rows in both the
// directory and a room has no agreed merge rule yet: stop loudly
// instead of corrupting it.
const HANDLED_SHARED = new Set([
  "blob_chunks",
  "asset_chunks",
  "meta",
  "snapshot",
  "schema_migrations",
  "rates",
  "backup_revisions",
  // assets: directory rows win; room rows merge in unless the id is
  // already covered by a directory row (see the room assets branch).
  "assets",
  // feature_versions: per-(deck, feature) change counters. The target's
  // fv_* triggers recreate rows while the feature tables are inserted,
  // so the export's rows are restored after both loops (below).
  "feature_versions",
]);
for (const [table, rows] of Object.entries(dirTables)) {
  if (HANDLED_SHARED.has(table) || rows.length === 0) continue;
  for (const room of Object.values(dump.rooms))
    if ((room.tables[table]?.length ?? 0) > 0)
      throw new Error(
        `table ${table} has rows in both the directory and a room; no merge rule is defined`,
      );
}

db.exec("PRAGMA foreign_keys=OFF");
db.exec("BEGIN");
try {
  // Schema creation seeds a few bookkeeping rows (e.g. the stage1
  // generation counter). The export is the source of truth for every
  // table it fills, so clear those tables first — schema_migrations is
  // the exception: each runtime keeps its own.
  const fillTables = new Set();
  for (const table of Object.keys(dirTables)) {
    if (table === "blob_chunks" || table === "rates" || table === "schema_migrations")
      continue;
    fillTables.add(table);
  }
  for (const room of Object.values(dump.rooms))
    for (const table of Object.keys(room.tables)) {
      if (table === "asset_chunks" || table === "meta" || table === "snapshot")
        continue;
      fillTables.add(table);
    }
  for (const table of fillTables)
    if (known.has(table)) db.exec(`DELETE FROM "${table}"`);
  // Directory tables.
  for (const [table, rows] of Object.entries(dirTables)) {
    // blob_chunks: bodies arrive via blobData. rates: transient.
    // schema_migrations: each runtime keeps its own bookkeeping; the
    // target already recorded its migrations when its schema was built.
    // backup_revisions: merged by id after both loops.
    // feature_versions: restored after both loops (trigger side effects).
    if (
      table === "blob_chunks" ||
      table === "rates" ||
      table === "schema_migrations" ||
      table === "backup_revisions" ||
      table === "feature_versions"
    )
      continue;
    if (table === "decks") {
      for (const row of rows) {
        if (row.status !== "ready")
          warnings.push(`deck ${row.id}: status was "${row.status}", imported as ready`);
        const { status, ...rest } = row;
        const state = stateByDeck.get(row.id) ?? Buffer.from([0, 0]);
        insert("decks", { ...rest, state: { $blob: state.toString("base64") } });
      }
      continue;
    }
    if (table === "assets") {
      for (const row of rows) {
        let mime = row.mime;
        if (mime === undefined || mime === null) {
          mime =
            row.hash != null
              ? blobMime.get(`${row.owner}/${row.hash}`)
              : undefined;
          if (mime === undefined) {
            // Legacy per-deck copy: the room asset carries the mime.
            for (const room of Object.values(dump.rooms)) {
              const found = (room.tables.assets ?? []).find((a) => a.id === row.id);
              if (found) {
                mime = found.mime;
                break;
              }
            }
          }
        }
        insert("assets", { ...row, mime: mime ?? "application/octet-stream" });
      }
      continue;
    }
    for (const row of rows) insert(table, row);
  }
  // Blob bodies -> files. The blobs table is keyed by (owner, hash):
  // the same content under several owners is several rows but one
  // content-addressed file, so write each hash only once.
  const writtenBlobs = new Set();
  for (const blob of dirTables.blobs ?? []) {
    const body = dump.directory.blobData?.[`${blob.owner}/${blob.hash}`];
    if (body === undefined) {
      warnings.push(`blob ${blob.hash}: no body in export (0-byte or missing chunks)`);
      continue;
    }
    if (writtenBlobs.has(blob.hash)) continue;
    writtenBlobs.add(blob.hash);
    writeBodyFile(`blob-${blob.hash}`, body, blob.bytes, `blob ${blob.hash}`);
  }
  // Room tables.
  for (const [deckId, room] of Object.entries(dump.rooms)) {
    for (const [table, rows] of Object.entries(room.tables)) {
      if (
        table === "asset_chunks" ||
        table === "meta" ||
        table === "snapshot" ||
        table === "backup_revisions" ||
        table === "feature_versions"
      )
        continue;
      if (table === "assets") {
        for (const row of rows) {
          const body = room.assetData?.[row.id];
          if (body !== undefined)
            writeBodyFile(row.id, body, row.bytes, `room asset ${row.id}`);
          else warnings.push(`room asset ${row.id}: no body in export`);
          if (directoryAssetIds.has(row.id)) continue;
          insert(
            "assets",
            {
              id: row.id,
              deck: deckId,
              owner: deckOwner.get(deckId),
              mime: row.mime,
              bytes: row.bytes,
              hash: null,
            },
            { keepRowid: false },
          );
        }
        continue;
      }
      if (table === "comments") {
        for (const row of rows)
          insert(table, { ...row, deck: deckId }, { keepRowid: false });
        continue;
      }
      if (table === "updates") {
        for (const row of rows)
          insert(
            table,
            { ...row, deck: deckId },
            { keepRowid: false, drop: ["seq"] },
          );
        continue;
      }
      for (const row of rows) insert(table, row, { keepRowid: false });
    }
  }
  // backup_revisions merge: one row per deck id, rev = max across the
  // directory and all rooms. The target's own triggers may have created
  // rows while users/members were inserted above, so clear first.
  const revisionById = new Map();
  const collectRevisions = (rows) => {
    for (const row of rows ?? []) {
      const prev = revisionById.get(row.id);
      if (prev === undefined || Number(row.rev) > Number(prev.rev))
        revisionById.set(row.id, row);
    }
  };
  collectRevisions(dirTables.backup_revisions);
  for (const room of Object.values(dump.rooms))
    collectRevisions(room.tables.backup_revisions);
  if (revisionById.size) {
    db.exec(`DELETE FROM "backup_revisions"`);
    for (const row of revisionById.values())
      insert("backup_revisions", row, { keepRowid: false });
  }
  // feature_versions restore: one row per (deck, feature), version = max
  // across the directory and all rooms. The target's fv_* triggers have
  // been creating and bumping rows while the feature tables were
  // inserted above, so clear first and write the export's counters as
  // the source of truth (polling clients compare against these values).
  const versionByKey = new Map();
  const collectVersions = (rows) => {
    for (const row of rows ?? []) {
      const key = `${row.deck}${row.feature}`;
      const prev = versionByKey.get(key);
      if (prev === undefined || Number(row.version) > Number(prev.version))
        versionByKey.set(key, row);
    }
  };
  collectVersions(dirTables.feature_versions);
  for (const room of Object.values(dump.rooms))
    collectVersions(room.tables.feature_versions);
  if (versionByKey.size) {
    db.exec(`DELETE FROM "feature_versions"`);
    for (const row of versionByKey.values())
      insert("feature_versions", row, { keepRowid: false });
  }
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
for (const [table, n] of [...inserted.entries()].sort())
  console.log(`inserted ${table}=${n}`);
for (const w of warnings) console.log("warning:", w);
const integrity = db.prepare("PRAGMA integrity_check").get();
console.log("integrity_check:", Object.values(integrity)[0]);
const fk = db.prepare("PRAGMA foreign_key_check").all();
console.log("foreign_key_check violations:", fk.length);
for (const row of fk.slice(0, 5)) console.log("  fk:", JSON.stringify(row));
for (const [table, n] of inserted) {
  const got = db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get();
  if (Number(got.n) !== n)
    throw new Error(`count mismatch on ${table}: inserted ${n}, target ${got.n}`);
}
console.log("row counts verified against the import");
db.close();
