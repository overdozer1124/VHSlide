import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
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
