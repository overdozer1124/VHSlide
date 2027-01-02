import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { unzipSync, strFromU8 } from "fflate";
import { createApplication } from "../../server/app.ts";
import { sample } from "../../src/model.ts";

const origin = "http://vhslide.test";
const exportPath = "/api/stage1/operators/migration-export";
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
const LEGACY = Buffer.from("legacy photo bytes");
const legacyId = "00000000-0000-4000-8000-000000000001";
let directory: string, base: string, app: ReturnType<typeof createApplication>;
let operator: string, plain: string, deckA: string, deckB: string;

function start(path: string, stage1Features: boolean) {
  return createApplication({
    directory: path,
    origin,
    clientId: "test-client",
    stage1Features,
    verifyIdentity: async (id) => ({ id, name: id, email: `${id}@example.test` }),
  });
}
async function listen(target: ReturnType<typeof createApplication>) {
  target.server.listen(0, "127.0.0.1");
  await once(target.server, "listening");
  return `http://127.0.0.1:${(target.server.address() as { port: number }).port}`;
}
async function login(url: string, credential: string) {
  const response = await fetch(`${url}/api/auth/google`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie")!.split(";")[0];
}
const get = (path: string, cookie = operator) =>
  fetch(base + exportPath + path, { headers: { Cookie: cookie } });
async function post(path: string, type: string, body: BodyInit) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { Origin: origin, Cookie: operator, "Content-Type": type },
    body,
  });
  assert.equal(response.status, 201, await response.clone().text());
  return (await response.json()) as { id: string; src: string };
}

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "vhslide-export-"));
  app = start(directory, true);
  base = await listen(app);
  operator = await login(base, "operator");
  plain = await login(base, "plain");
  const json = "application/json";
  deckA = (await post("/api/decks", json, JSON.stringify(sample()))).id;
  deckB = (await post("/api/decks", json, JSON.stringify(sample()))).id;
  await post(`/api/decks/${deckA}/assets`, "image/png", PNG);
  const db = new DatabaseSync(join(directory, "vhslide.sqlite"));
  db.prepare(
    "INSERT INTO stage1_operators(subject, public_id, added_at, added_by) VALUES(?,?,?,?)",
  ).run("operator", "public-operator", Date.now(), "operator");
  db.prepare(
    "INSERT INTO comments(id,deck,slide,author,name,text,x,y,created) VALUES(?,?,?,?,?,?,?,?,?)",
  ).run("note", deckA, "s", "operator", "operator", "付箋", 0.5, 0.5, 1);
  // A photo from before deduplication is stored under its own id.
  db.prepare(
    "INSERT INTO assets(id,deck,owner,mime,bytes,hash) VALUES(?,?,?,?,?,NULL)",
  ).run(legacyId, deckB, "operator", "image/png", LEGACY.length);
  db.prepare("INSERT INTO restore_jobs VALUES(?)").run(deckB);
  db.close();
  await mkdir(join(directory, "assets"), { recursive: true });
  await writeFile(join(directory, "assets", legacyId), LEGACY);
});
after(async () => {
  await app.close();
  await rm(directory, { recursive: true, force: true });
});

test("only a signed-in operator can read any part of the export", async () => {
  for (const path of ["", "/directory", "/blobs/a%2Fb", `/decks/${deckA}`]) {
    assert.equal((await get(path, "")).status, 401, path);
    const denied = await get(path, plain);
    assert.equal(denied.status, 403, path);
    assert.deepEqual(await denied.json(), {
      error: "運営者として登録されていません。",
    });
  }
});

test("the export stays hidden while stage 1 is off", async () => {
  const other = await mkdtemp(join(tmpdir(), "vhslide-export-off-"));
  const off = start(other, false);
  try {
    const url = await listen(off);
    const cookie = await login(url, "operator");
    const response = await fetch(url + exportPath, {
      headers: { Cookie: cookie },
    });
    assert.equal(response.status, 404);
  } finally {
    await off.close();
    await rm(other, { recursive: true, force: true });
  }
});

test("the parts carry the directory and each work separately", async () => {
  const manifest = (await (await get("")).json()) as any;
  assert.deepEqual(Object.keys(manifest), ["version", "exportedAt", "deckIds"]);
  assert.equal(manifest.version, 2);
  assert.deepEqual(manifest.deckIds, [deckA, deckB].sort());

  const response = await get("/directory");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const part = (await response.json()) as any;
  const { tables } = part.directory;
  for (const table of ["comments", "updates", "restore_jobs", "restore_uploads"])
    assert.equal(tables[table], undefined, table);
  const status = (id: string) =>
    tables.decks.find((deck: any) => deck.id === id).status;
  assert.equal(status(deckA), "ready");
  assert.equal(status(deckB), "restoring");
  assert.equal("state" in tables.decks[0], false);
  assert.equal("mime" in tables.assets[0], false);
  assert.equal(part.blobKeys.length, 1);

  const key = part.blobKeys[0];
  const blob = (await (
    await get(`/blobs/${encodeURIComponent(key)}`)
  ).json()) as any;
  assert.equal(blob.key, key);
  assert.ok(Buffer.from(blob.data, "base64").equals(PNG));

  const workA = (await (await get(`/decks/${deckA}`)).json()) as any;
  assert.equal(workA.room.tables.comments[0].text, "付箋");
  assert.equal("deck" in workA.room.tables.comments[0], false);
  assert.ok(workA.room.tables.snapshot[0].data.$blob);
  assert.deepEqual(workA.room.assetIds, [], "shared photos travel as blobs");
  const workB = (await (await get(`/decks/${deckB}`)).json()) as any;
  assert.deepEqual(workB.room.tables.comments, []);
  assert.deepEqual(workB.room.assetIds, [legacyId]);
  const asset = (await (
    await get(`/decks/${deckB}/assets/${legacyId}`)
  ).json()) as any;
  assert.ok(Buffer.from(asset.data, "base64").equals(LEGACY));
});

test("parts that do not exist are answered with 404", async () => {
  for (const path of [
    "/nothing",
    "/blobs/operator%2F..%2Fvhslide.sqlite",
    "/blobs/%E0",
    `/decks/${legacyId}`,
    `/decks/${deckA}/assets/${legacyId}`,
    `/decks/${deckB}/assets/..%2Fvhslide.sqlite`,
  ])
    assert.equal((await get(path)).status, 404, path);
});

/** The export code of the operations page, without its screen. */
async function pageExport(fetcher: typeof fetch) {
  const html = await readFile("public/operate.html", "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  assert.ok(script.trimEnd().endsWith("boot();"));
  return new Function(
    "fetch",
    `${script.replace(/boot\(\);\s*$/, "")}; return { buildZip, collectExport };`,
  )(fetcher) as {
    buildZip(files: { name: string; text: string }[], date: Date): BlobPart[];
    collectExport(
      signal: AbortSignal,
      onProgress: (text: string) => void,
    ): Promise<{ files: { name: string; text: string }[]; deckCount: number }>;
  };
}
const signedIn: typeof fetch = (path, init) =>
  fetch(base + path, { ...init, headers: { Cookie: operator } });

test("the page's ZIP holds the same files as download.mjs", async () => {
  const out = join(directory, "out");
  await promisify(execFile)(
    "node",
    ["migration-tools/download.mjs", base, out],
    { env: { ...process.env, VHSLIDE_COOKIE: operator } },
  );
  const page = await pageExport(signedIn);
  const progress: string[] = [];
  const { files, deckCount } = await page.collectExport(
    new AbortController().signal,
    (text) => progress.push(text),
  );
  assert.equal(deckCount, 2);
  assert.ok(progress.includes("作品 1/2 を取得しています…"));
  assert.ok(progress.includes("作品 2/2 を取得しています…"));
  const zip = new Uint8Array(
    await new Blob(page.buildZip(files, new Date(2027, 0, 2, 3, 4))).arrayBuffer(),
  );
  const entries = unzipSync(zip);
  assert.deepEqual(Object.keys(entries), [
    "manifest.json",
    "directory.json",
    ...[deckA, deckB].sort().map((id) => `decks/${id}.json`),
  ]);
  for (const [name, bytes] of Object.entries(entries)) {
    const mine = JSON.parse(strFromU8(bytes));
    const theirs = JSON.parse(await readFile(join(out, name), "utf8"));
    if (name === "manifest.json") mine.exportedAt = theirs.exportedAt;
    assert.deepEqual(mine, theirs, name);
  }
  // An independent reader also checks every CRC32.
  const path = join(directory, "export.zip");
  await writeFile(path, zip);
  const { stdout } = await promisify(execFile)("python3", [
    "-I",
    "-c",
    "import sys,zipfile; print(zipfile.ZipFile(sys.argv[1]).testzip())",
    path,
  ]);
  assert.equal(stdout.trim(), "None");
});

test("a failed part or a stop ends the page's export without files", async () => {
  const failing = await pageExport((path, init) =>
    String(path).endsWith(deckB)
      ? Promise.resolve(Response.json({ error: "失敗" }, { status: 500 }))
      : signedIn(path, init),
  );
  await assert.rejects(
    failing.collectExport(new AbortController().signal, () => {}),
    /失敗/,
  );
  const controller = new AbortController();
  const page = await pageExport(signedIn);
  await assert.rejects(
    page.collectExport(controller.signal, (text) => {
      if (text.startsWith("作品 1/2")) controller.abort();
    }),
    { name: "AbortError" },
  );
});
