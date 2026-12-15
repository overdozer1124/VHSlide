// Compare the Cloudflare-side schema (from a migration export) with the
// Node-side schema (a fresh vhslide.sqlite). Prints table/column deltas.
// Usage: node schema-diff.mjs <export.json> <node.sqlite>
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const [exportPath, targetPath] = process.argv.slice(2);
const dump = JSON.parse(readFileSync(exportPath, "utf8"));
const db = new DatabaseSync(targetPath, { readOnly: true });

function columnsOf(createSql) {
  const start = createSql.indexOf("(");
  const end = createSql.lastIndexOf(")");
  const inner = createSql.slice(start + 1, end);
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of inner) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  const cols = [];
  for (const part of parts) {
    const name = part.trim().split(/\s+/)[0].replace(/["`[\]]/g, "");
    if (/^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)$/i.test(name)) continue;
    cols.push(name);
  }
  return cols;
}

const nodeSchema = {};
for (const row of db
  .prepare(
    "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  )
  .all())
  nodeSchema[row.name] = row.sql;
db.close();

function diffSide(label, cfSchema) {
  console.log(`=== ${label} ===`);
  const cfTables = Object.keys(cfSchema);
  const nodeTables = Object.keys(nodeSchema);
  for (const t of cfTables)
    if (!nodeTables.includes(t)) console.log(`CF-only table: ${t}`);
  for (const t of nodeTables)
    if (!cfTables.includes(t)) console.log(`Node-only table: ${t} :: ${nodeSchema[t].slice(0, 120)}`);
  for (const t of cfTables) {
    if (!nodeTables.includes(t)) continue;
    const cfCols = columnsOf(cfSchema[t]);
    const nodeCols = columnsOf(nodeSchema[t]);
    const onlyCf = cfCols.filter((c) => !nodeCols.includes(c));
    const onlyNode = nodeCols.filter((c) => !cfCols.includes(c));
    if (onlyCf.length || onlyNode.length)
      console.log(`table ${t}: CF-only cols [${onlyCf}] Node-only cols [${onlyNode}]`);
  }
}
diffSide("directory", dump.directory.schema);
for (const [deckId, room] of Object.entries(dump.rooms))
  diffSide(`room ${deckId.slice(0, 8)}`, room.schema);
