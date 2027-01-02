import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  writeFile,
  mkdir,
  readdir,
  readFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import type { Miniflare } from "miniflare";
import * as Y from "yjs";
import { harness } from "./harness.ts";
import { sample } from "../../src/model.ts";
import { fromBase64, readSharedDeck } from "../../src/sharedDeck.ts";

const origin = "http://vhslide.test";
const execFileP = promisify(execFile);
const root = process.cwd();

// A 1x1 white JPEG, small enough to inline.
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==",
  "base64",
);

async function waitHealth(port: number) {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`node app on ${port} did not come up`);
}

test("migration: split export imports into the node app", async () => {
  const storage = await mkdtemp(join(tmpdir(), "vhslide-mig-cf-"));
  const work = await mkdtemp(join(tmpdir(), "vhslide-mig-work-"));
  const dataDir = join(work, "data");
  let mf: Miniflare | undefined;
  const children: ReturnType<typeof spawn>[] = [];
  try {
    const fixture = await harness(storage, origin, undefined, {
      STAGE1_FEATURES: "1",
      STAGE1_ENV_ID: "vhslide",
    });
    mf = fixture.start();
    const login = await mf.dispatchFetch(`${origin}/api/auth/google`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ credential: await fixture.sign("mig-owner") }),
    });
    assert.equal(login.status, 200, await login.clone().text());
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    const post = (path: string, body: BodyInit, type?: string) =>
      mf!.dispatchFetch(`${origin}${path}`, {
        method: "POST",
        headers: {
          Origin: origin,
          ...(type ? { "Content-Type": type } : {}),
          Cookie: cookie,
        },
        body,
      });

    // Two decks: the split export must carry each as its own part.
    const deckA = sample();
    const madeA = await post(
      "/api/decks",
      JSON.stringify(deckA),
      "application/json",
    );
    assert.equal(madeA.status, 201, await madeA.clone().text());
    const { id: deckIdA } = (await madeA.json()) as { id: string };
    const deckB = { ...sample(), title: "移行テストB" };
    const madeB = await post(
      "/api/decks",
      JSON.stringify(deckB),
      "application/json",
    );
    assert.equal(madeB.status, 201, await madeB.clone().text());
    const { id: deckIdB } = (await madeB.json()) as { id: string };

    // A real photo on deck A: blob bytes must survive the round trip.
    const uploaded = await post(
      `/api/decks/${deckIdA}/assets`,
      JPEG,
      "image/jpeg",
    );
    assert.equal(uploaded.status, 201, await uploaded.clone().text());
    const { src } = (await uploaded.json()) as { src: string };
    const assetId = src.split("/").pop()!;

    // Build the version-2 parts through the same internal calls the
    // operator routes make (manifest + directory + one part per deck).
    const directoryNs = await mf.getDurableObjectNamespace("DIRECTORY");
    const directoryStub = directoryNs.get(
      directoryNs.idFromName("directory-v1"),
    );
    const directoryDump = (await (
      await directoryStub.fetch("https://internal/internal/migration-export")
    ).json()) as any;
    const roomsNs = await mf.getDurableObjectNamespace("ROOMS");
    const partsDir = join(work, "parts");
    await mkdir(join(partsDir, "decks"), { recursive: true });
    await writeFile(
      join(partsDir, "manifest.json"),
      JSON.stringify({
        version: 2,
        exportedAt: Date.now(),
        deckIds: [deckIdA, deckIdB],
      }),
    );
    await writeFile(
      join(partsDir, "directory.json"),
      JSON.stringify({ version: 2, part: "directory", directory: directoryDump }),
    );
    for (const deckId of [deckIdA, deckIdB]) {
      const roomStub = roomsNs.get(roomsNs.idFromName(deckId));
      const roomDump = (await (
        await roomStub.fetch("https://internal/internal/migration-export")
      ).json()) as any;
      assert.equal(
        roomDump.tables.asset_chunks,
        undefined,
        "room chunk rows stay out of the dump (bodies are fetched per asset)",
      );
      // Mirror download.mjs: fetch each asset body and merge it back into
      // the room dump as assetData for the importer.
      const assetData: Record<string, string> = {};
      for (const assetId of roomDump.assetIds ?? []) {
        const assetPart = (await (
          await roomStub.fetch(
            `https://internal/internal/migration-export/assets/${encodeURIComponent(assetId)}`,
          )
        ).json()) as any;
        assert.equal(assetPart.assetId, assetId);
        assetData[assetId] = assetPart.data;
      }
      roomDump.assetData = assetData;
      delete roomDump.assetIds;
      await writeFile(
        join(partsDir, "decks", `${deckId}.json`),
        JSON.stringify({ version: 2, part: "deck", deckId, room: roomDump }),
      );
    }
    const dirTables = directoryDump.tables;
    assert.ok(dirTables.users.length >= 1, "users exported");
    assert.ok(
      dirTables.decks.some((d: any) => d.id === deckIdA) &&
        dirTables.decks.some((d: any) => d.id === deckIdB),
      "both decks exported",
    );
    const blobBodies = Object.values(directoryDump.blobData ?? {}) as string[];
    assert.ok(
      blobBodies.some((b) => Buffer.from(b, "base64").equals(JPEG)),
      "photo bytes exported reassembled",
    );
    assert.equal(
      dirTables.blob_chunks,
      undefined,
      "chunk rows stay out of the dump (bodies ride in blobData)",
    );

    // Boot the node app once to create the schema, then stop it.
    const boot = (port: number) => {
      const child = spawn("node", ["migration-tools/boot-node.mts"], {
        cwd: root,
        env: { ...process.env, DATA_DIR: dataDir, PORT: String(port) },
        stdio: "pipe",
      });
      children.push(child);
      return child;
    };
    boot(3211);
    await waitHealth(3211);
    children[0].kill("SIGTERM");
    await new Promise((r) => children[0].once("exit", r));

    // Import from the parts directory.
    const { stdout } = await execFileP(
      "node",
      ["migration-tools/import.mjs", partsDir, join(dataDir, "vhslide.sqlite")],
      { cwd: root },
    );
    assert.match(stdout, /integrity_check: ok/);
    assert.match(stdout, /foreign_key_check violations: 0/);
    assert.match(stdout, /row counts verified/);

    // Rowids preserved (members is the ordering-sensitive table family).
    const db = new DatabaseSync(join(dataDir, "vhslide.sqlite"), {
      readOnly: true,
    });
    const memberRowids = db
      .prepare("SELECT rowid FROM members ORDER BY rowid")
      .all()
      .map((r: any) => r.rowid);
    assert.deepEqual(
      memberRowids,
      dirTables.members.map((m: any) => m.__rowid),
    );
    db.close();

    // Boot on the imported data and read both decks back through the API.
    boot(3212);
    await waitHealth(3212);
    const nodeLogin = await fetch(`http://127.0.0.1:3212/api/auth/google`, {
      method: "POST",
      headers: {
        Origin: "http://127.0.0.1:3212",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ credential: "mig-owner" }),
    });
    assert.equal(nodeLogin.status, 200, await nodeLogin.clone().text());
    const nodeCookie = nodeLogin.headers.get("set-cookie")!.split(";")[0];
    for (const [deckId, source] of [
      [deckIdA, deckA],
      [deckIdB, deckB],
    ] as const) {
      const stateResponse = await fetch(
        `http://127.0.0.1:3212/api/decks/${deckId}`,
        { headers: { Cookie: nodeCookie } },
      );
      assert.equal(stateResponse.status, 200, await stateResponse.clone().text());
      const { state } = (await stateResponse.json()) as { state: string };
      const doc = new Y.Doc();
      Y.applyUpdate(doc, fromBase64(state));
      const restored = readSharedDeck(doc);
      assert.equal(restored.title, source.title);
      assert.equal(restored.slides.length, source.slides.length);
      doc.destroy();
    }
    // The photo is served back byte for byte.
    const photo = await fetch(
      `http://127.0.0.1:3212/api/decks/${deckIdA}/assets/${assetId}`,
      { headers: { Cookie: nodeCookie } },
    );
    assert.equal(photo.status, 200);
    assert.ok(Buffer.from(await photo.arrayBuffer()).equals(JPEG));
    children[1].kill("SIGTERM");
    await new Promise((r) => children[1].once("exit", r));
  } finally {
    for (const child of children) child.kill("SIGKILL");
    await mf?.dispose();
    await rm(storage, { recursive: true, force: true });
    await rm(work, { recursive: true, force: true });
  }
});

/** Everything about a downloaded part except its values. */
function shape(part: any) {
  const database = part.directory ?? part.room;
  return {
    keys: Object.keys(part),
    databaseKeys: Object.keys(database),
    schema: database.schema,
    columns: Object.fromEntries(
      Object.entries(database.tables as Record<string, object[]>)
        .filter(([, rows]) => rows.length)
        .map(([name, rows]) => [name, Object.keys(rows[0])]),
    ),
  };
}

test("migration: both servers answer the operators' export in the same form", async () => {
  const storage = await mkdtemp(join(tmpdir(), "vhslide-mig-cf-"));
  const work = await mkdtemp(join(tmpdir(), "vhslide-mig-work-"));
  const dataDir = join(work, "data");
  const cfBase = "http://127.0.0.1:3213";
  const nodeBase = "http://127.0.0.1:3214";
  const children: ReturnType<typeof spawn>[] = [];
  let mf: Miniflare | undefined;
  const boot = async (directory: string, port: number) => {
    const child = spawn("node", ["migration-tools/boot-node.mts"], {
      cwd: root,
      env: {
        ...process.env,
        DATA_DIR: directory,
        PORT: String(port),
        STAGE1_FEATURES: "1",
      },
      stdio: "ignore",
    });
    children.push(child);
    await waitHealth(port);
    return async () => {
      child.kill("SIGTERM");
      await new Promise((r) => child.once("exit", r));
    };
  };
  const signIn = async (base: string, credential: string) => {
    const response = await fetch(`${base}/api/auth/google`, {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.headers.get("set-cookie")!.split(";")[0];
  };
  const fill = async (base: string, cookie: string) => {
    const post = async (path: string, type: string, body: BodyInit) => {
      const response = await fetch(base + path, {
        method: "POST",
        headers: { Origin: base, "Content-Type": type, Cookie: cookie },
        body,
      });
      assert.ok(response.ok, await response.clone().text());
      return (await response.json()) as { id: string };
    };
    const deck = sample();
    const { id } = await post(
      "/api/decks",
      "application/json",
      JSON.stringify(deck),
    );
    await post(`/api/decks/${id}/assets`, "image/jpeg", JPEG);
    await post(
      `/api/decks/${id}/comments`,
      "application/json",
      JSON.stringify({ slide: deck.slides[0].id, text: "付箋", x: 0.1, y: 0.1 }),
    );
    return id;
  };
  const addOperator = (file: string) => {
    const db = new DatabaseSync(file);
    db.prepare(
      "INSERT INTO stage1_operators(subject, public_id, added_at, added_by) VALUES('mig-owner','mig-public',1,'mig-owner')",
    ).run();
    db.close();
  };
  const download = async (base: string, cookie: string, out: string) => {
    await execFileP("node", ["migration-tools/download.mjs", base, out], {
      cwd: root,
      env: { ...process.env, VHSLIDE_COOKIE: cookie },
    });
    const read = async (name: string) =>
      JSON.parse(await readFile(join(out, name), "utf8"));
    const manifest = await read("manifest.json");
    assert.equal(manifest.deckIds.length, 1);
    return {
      files: (await readdir(out, { recursive: true })).sort(),
      manifest,
      directory: await read("directory.json"),
      deck: await read(`decks/${manifest.deckIds[0]}.json`),
    };
  };
  try {
    const fixture = await harness(storage, cfBase, 3213, {
      STAGE1_FEATURES: "1",
      STAGE1_ENV_ID: "vhslide",
    });
    mf = fixture.start();
    await mf.ready;
    let cookie = await signIn(cfBase, await fixture.sign("mig-owner"));
    await fill(cfBase, cookie);
    const denied = await fetch(
      `${cfBase}/api/stage1/operators/migration-export`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(denied.status, 403);
    await mf.dispose();
    // No route registers the first operator: write it to the stored directory.
    for (const name of await readdir(storage, { recursive: true }))
      if (name.endsWith(".sqlite") && name.includes("Directory")) {
        const db = new DatabaseSync(join(storage, name));
        const own = db
          .prepare("SELECT 1 FROM sqlite_master WHERE name='stage1_operators'")
          .get();
        db.close();
        if (own) addOperator(join(storage, name));
      }
    mf = fixture.start();
    await mf.ready;
    const cloudflare = await download(cfBase, cookie, join(work, "cf"));

    const stop = await boot(dataDir, 3214);
    cookie = await signIn(nodeBase, "mig-owner");
    const deckId = await fill(nodeBase, cookie);
    addOperator(join(dataDir, "vhslide.sqlite"));
    const node = await download(nodeBase, cookie, join(work, "node"));
    await stop();

    const anonymous = (files: string[]) =>
      files.map((file) => file.replace(/[a-f0-9-]{36}/, "ID"));
    assert.deepEqual(anonymous(node.files), anonymous(cloudflare.files));
    assert.deepEqual(
      Object.keys(node.manifest),
      Object.keys(cloudflare.manifest),
    );
    for (const part of ["directory", "deck"] as const) {
      const expected = shape(cloudflare[part]),
        actual = shape(node[part]);
      // Counters this server keeps elsewhere: rate limits live in memory,
      // and a work's revision is one number, carried by the directory.
      delete expected.columns[part === "directory" ? "rates" : "backup_revisions"];
      assert.deepEqual(actual, expected, part);
    }
    assert.deepEqual(
      Object.values(node.directory.directory.blobData),
      Object.values(cloudflare.directory.directory.blobData),
    );

    // The importer accepts this server's export: a full round trip.
    const copy = join(work, "copy");
    await (await boot(copy, 3214))();
    const { stdout } = await execFileP(
      "node",
      [
        "migration-tools/import.mjs",
        join(work, "node"),
        join(copy, "vhslide.sqlite"),
      ],
      { cwd: root },
    );
    assert.match(stdout, /foreign_key_check violations: 0/);
    assert.match(stdout, /row counts verified/);
    await boot(copy, 3214);
    const again = await download(nodeBase, cookie, join(work, "again"));
    assert.deepEqual(again.manifest.deckIds, [deckId]);
    assert.deepEqual(
      again.deck.room.tables.comments.map((c: any) => c.text),
      ["付箋"],
    );
    assert.deepEqual(
      again.directory.directory.blobData,
      node.directory.directory.blobData,
    );
  } finally {
    for (const child of children) child.kill("SIGKILL");
    await mf?.dispose().catch(() => {});
    await rm(storage, { recursive: true, force: true });
    await rm(work, { recursive: true, force: true });
  }
});
