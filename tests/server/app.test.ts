import { exerciseEmbedStates } from "../support/embedStates.ts";
import { exerciseEmbedAnswers } from "../support/embedAnswers.ts";
import {
  exerciseWorksheets,
  exerciseWorksheetBigAnswer,
} from "../support/worksheets.ts";
import { exerciseUserApps } from "../support/userApps.ts";
import { exerciseWorksheetMerge } from "../support/worksheetMerge.ts";
import { exercisePermissionOrder } from "../support/permission-order.ts";
import { exerciseSurveys } from "../support/surveys.ts";
import { exerciseWebbing } from "../support/webbing.ts";
import {
  exerciseThinking,
  exerciseThinkingBoards,
} from "../support/thinking.ts";
import { exerciseDeckPoll } from "../support/poll.ts";
import { exerciseEditSlides } from "../support/editSlides.ts";
import { exerciseGalleryCounts } from "../support/gallery.ts";
import {
  exerciseHostFollow,
  measureHostFollow40,
} from "../support/host-follow.ts";
import { COLLABORATION_PROTOCOL } from "../../src/collaborationProtocol.ts";
import { exerciseDeletedMedia } from "../support/deleted-media.ts";
import { exerciseJoinApprovals } from "../support/join-approval-features.ts";
import { acceptAndApprove } from "../support/join-approval.ts";
import { swapRowGroups } from "../../src/model.ts";
import { applyDeckChange } from "../../src/sharedDeck.ts";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import * as Y from "yjs";
import { WebSocket } from "ws";
import { createApplication } from "../../server/app.ts";
import { sample, blank } from "../../src/model.ts";
import {
  readSharedDeck,
  sharedText,
  toBase64,
  fromBase64,
} from "../../src/sharedDeck.ts";

const origin = "http://vhslide.test";
let directory: string, base: string, app: ReturnType<typeof createApplication>;
let alice: string, bob: string, eve: string;
async function start(options: { introPage?: boolean } = {}) {
  app = createApplication({
    directory,
    origin,
    clientId: "test-client",
    verifyIdentity: async (credential) => {
      if (!/^(alice|bob|eve|student-\d+)$/.test(credential))
        throw new Error("invalid");
      return {
        id: credential,
        name: credential,
        email: `${credential}@example.test`,
      };
    },
    ...options,
  });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
}
async function request(
  path: string,
  method = "GET",
  value?: unknown,
  cookie = alice,
  requestOrigin = origin,
) {
  return fetch(base + path, {
    method,
    headers: {
      Origin: requestOrigin,
      Cookie: cookie ?? "",
      ...(value instanceof Buffer
        ? { "Content-Type": "image/png" }
        : { "Content-Type": "application/json" }),
    },
    ...(value === undefined
      ? {}
      : { body: value instanceof Buffer ? value : JSON.stringify(value) }),
  });
}
async function signIn(name: string) {
  const response = await request(
    "/api/auth/google",
    "POST",
    { credential: name },
    "",
  );
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie")!.split(";")[0];
}
async function create() {
  const response = await request("/api/decks", "POST", sample());
  assert.equal(response.status, 201);
  return (await response.json()).id as string;
}
async function invite(id: string, cookie: string) {
  const response = await request(`/api/decks/${id}/invite`, "POST");
  const token = new URL((await response.json()).url).searchParams.get("join");
  await acceptAndApprove(request, id, token, cookie, alice);
  const { user } = await (
    await request("/api/session", "GET", undefined, cookie)
  ).json();
  assert.equal(
    (
      await request(
        `/api/decks/${id}/members/${encodeURIComponent(user.id)}`,
        "PATCH",
        { mode: "all", comment: true, rows: [], columns: [], slides: [] },
      )
    ).status,
    200,
  );
  return token;
}
async function connect(id: string, cookie: string) {
  const ws = new WebSocket(
    `${base.replace("http", "ws")}/api/decks/${id}/live`,
    { headers: { Origin: origin, Cookie: cookie } },
  );
  const doc = new Y.Doc();
  const messages: any[] = [];
  await new Promise<void>((done, fail) => {
    ws.on("error", fail);
    ws.on("message", (data, binary) => {
      if (binary) {
        Y.applyUpdate(doc, new Uint8Array(data as Buffer));
        done();
      } else messages.push(JSON.parse(data.toString()));
    });
  });
  return { ws, doc, messages };
}
async function until(check: () => boolean) {
  const end = Date.now() + 8000;
  while (!check()) {
    assert.ok(Date.now() < end, "timed out waiting for sync");
    await new Promise((done) => setTimeout(done, 20));
  }
}
before(async () => {
  directory = await mkdtemp(join(tmpdir(), "vhslide-server-"));
  await start();
  alice = await signIn("alice");
  bob = await signIn("bob");
  eve = await signIn("eve");
});
after(async () => {
  await app.close();
  await rm(directory, { recursive: true, force: true });
});

test("requires Google identity and same-origin writes, and protects sessions", async () => {
  assert.equal(
    (await request("/api/decks", "POST", { version: 3 })).status,
    400,
  );
  assert.equal((await request("/api/decks", "GET", undefined, "")).status, 401);
  assert.equal(
    (await request("/api/auth/google", "POST", { credential: "forged" }, ""))
      .status,
    401,
  );
  assert.equal(
    (await request("/api/decks", "POST", sample(), alice, "http://evil.test"))
      .status,
    403,
  );
  const login = await request(
    "/api/auth/google",
    "POST",
    { credential: "alice" },
    "",
  );
  assert.match(login.headers.get("set-cookie")!, /HttpOnly/);
  assert.match(login.headers.get("set-cookie")!, /SameSite=Lax/);
});
test("shares only through authenticated invitations and can revoke a member immediately", async () => {
  const id = await create();
  assert.equal(
    (await request(`/api/decks/${id}`, "GET", undefined, bob)).status,
    404,
  );
  const token = await invite(id, bob);
  assert.equal(
    (await request(`/api/decks/${id}`, "GET", undefined, bob)).status,
    200,
  );
  assert.equal(
    (await request(`/api/decks/${id}/invite`, "POST", undefined, bob)).status,
    404,
  );
  const peer = await connect(id, bob);
  const closed = once(peer.ws, "close");
  assert.equal(
    (await request(`/api/decks/${id}/members/bob`, "DELETE")).status,
    200,
  );
  assert.equal((await closed)[0], 4003);
  assert.equal(
    (await request(`/api/decks/${id}`, "GET", undefined, bob)).status,
    404,
  );
  await request(`/api/decks/${id}/invite`, "DELETE");
  assert.equal(
    (await request(`/api/invites/${token}/accept`, "POST", undefined, eve))
      .status,
    404,
  );
  peer.doc.destroy();
});
test("stores private photos, validates file type, and denies cross-project asset references", async () => {
  const id = await create(),
    other = await create();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    "base64",
  );
  const uploaded = await request(`/api/decks/${id}/assets`, "POST", png);
  assert.equal(uploaded.status, 201);
  const { src } = await uploaded.json();
  assert.equal((await request(src, "GET", undefined, eve)).status, 404);
  const picture = await request(src);
  assert.equal(picture.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), png);
  assert.equal(
    (
      await request(
        `/api/decks/${id}/assets`,
        "POST",
        Buffer.from("<svg></svg>"),
      )
    ).status,
    400,
  );
  const peer = await connect(other, alice);
  const slide = readSharedDeck(peer.doc).slides[0];
  const elements = peer.doc
    .getMap<Y.Map<unknown>>("slides")
    .get(slide.id)!
    .get("elements") as Y.Map<Y.Map<unknown>>;
  const element = new Y.Map<unknown>();
  elements.set("bad-photo", element);
  for (const [key, value] of Object.entries({
    type: "image",
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    src,
    rank: 100,
  }))
    element.set(key, value);
  peer.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "bad",
      update: toBase64(Y.encodeStateAsUpdate(peer.doc)),
    }),
  );
  await until(() => peer.messages.some((m) => m.type === "error"));
  const state = (await (await request(`/api/decks/${other}`)).json()).state;
  const restored = new Y.Doc();
  Y.applyUpdate(restored, fromBase64(state));
  assert.equal(
    readSharedDeck(restored).slides[0].elements.some(
      (e) => e.id === "bad-photo",
    ),
    false,
  );
  peer.ws.terminate();
  peer.doc.destroy();
  restored.destroy();
});
test("identical photos are stored and charged once per owner across decks", async () => {
  const owner = await signIn("student-880");
  const usage = async () =>
    (await (await request("/api/usage", "GET", undefined, owner)).json())
      .used as number;
  const makeDeck = async () => {
    const response = await request("/api/decks", "POST", sample(), owner);
    assert.equal(response.status, 201);
    return (await response.json()).id as string;
  };
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    "base64",
  );
  const first = await makeDeck(),
    second = await makeDeck();
  assert.equal(await usage(), 0);
  const up1 = await request(`/api/decks/${first}/assets`, "POST", png, owner);
  assert.equal(up1.status, 201);
  const src1 = (await up1.json()).src as string;
  assert.equal(await usage(), png.length);
  // The same bytes in a second deck, and again in the first, cost nothing.
  const up2 = await request(
    `/api/decks/${second}/assets`,
    "POST",
    png,
    owner,
  );
  assert.equal(up2.status, 201);
  const src2 = (await up2.json()).src as string;
  assert.notEqual(src1, src2);
  assert.equal(
    (await request(`/api/decks/${first}/assets`, "POST", png, owner)).status,
    201,
  );
  assert.equal(await usage(), png.length);
  // Both decks serve the shared copy.
  for (const src of [src1, src2]) {
    const got = await request(src, "GET", undefined, owner);
    assert.equal(got.status, 200);
    assert.deepEqual(Buffer.from(await got.arrayBuffer()), png);
  }
  // Deleting one deck keeps the photo (and its charge) for the other.
  assert.equal(
    (await request(`/api/decks/${second}/trash`, "POST", undefined, owner))
      .status,
    200,
  );
  assert.equal(
    (await request(`/api/decks/${second}`, "DELETE", undefined, owner))
      .status,
    200,
  );
  assert.equal(await usage(), png.length);
  assert.equal((await request(src1, "GET", undefined, owner)).status, 200);
  // Deleting the last referencing deck frees the space.
  assert.equal(
    (await request(`/api/decks/${first}/trash`, "POST", undefined, owner))
      .status,
    200,
  );
  assert.equal(
    (await request(`/api/decks/${first}`, "DELETE", undefined, owner)).status,
    200,
  );
  assert.equal(await usage(), 0);
});
test("40 authenticated peers merge simultaneous text edits and survive a server restart", async () => {
  const id = await create();
  const inviteResponse = await request(`/api/decks/${id}/invite`, "POST");
  const token = new URL((await inviteResponse.json()).url).searchParams.get(
    "join",
  );
  const cookies: string[] = [],
    joins: string[] = [];
  for (let i = 0; i < 40; i++) {
    const cookie = await signIn(`student-${i}`);
    cookies.push(cookie);
    const joined = await request(
      `/api/invites/${token}/accept`,
      "POST",
      undefined,
      cookie,
    );
    assert.equal(joined.status, 202);
    joins.push((await joined.json()).requestId);
  }
  assert.equal(
    (
      await request(`/api/decks/${id}/join-requests/approve`, "POST", {
        requestIds: joins,
      })
    ).status,
    200,
  );
  for (let i = 0; i < 40; i++)
    assert.equal(
      (
        await request(`/api/decks/${id}/members/student-${i}`, "PATCH", {
          mode: "all",
          comment: true,
          rows: [],
          columns: [],
          slides: [],
        })
      ).status,
      200,
    );
  const clients = await Promise.all(
    cookies.map((cookie) => connect(id, cookie)),
  );
  const original = readSharedDeck(clients[0].doc).slides[0],
    element = original.elements[0];
  clients.forEach((client, i) => {
    sharedText(client.doc, original.id, element.id)!.insert(0, `[${i}]`);
    client.ws.send(
      JSON.stringify({
        type: "update",
        protocol: COLLABORATION_PROTOCOL,
        id: String(i),
        update: toBase64(Y.encodeStateAsUpdate(client.doc)),
      }),
    );
  });
  await until(() =>
    clients.every(
      (client) =>
        (
          sharedText(client.doc, original.id, element.id)!
            .toString()
            .match(/\[\d+\]/g) ?? []
        ).length === 40,
    ),
  );
  const expected = readSharedDeck(clients[0].doc);
  for (const client of clients) {
    assert.deepEqual(readSharedDeck(client.doc), expected);
    client.ws.terminate();
    client.doc.destroy();
  }
  await request(
    `/api/decks/${id}/comments/77777777-1234-4567-8901-123456789abc`,
    "PUT",
    {
      slide: expected.slides[0].id,
      text: "再起動後も付箋の見た目を保存",
      x: 0.2,
      y: 0.3,
      color: "#d2edff",
      w: 0.37,
      h: 0.43,
    },
  );
  await app.close();
  await start();
  const notesAfter = (await (await request(`/api/decks/${id}/comments`)).json())
    .comments;
  assert.equal(notesAfter[0].color, "#d2edff");
  assert.equal(notesAfter[0].w, 0.37);
  assert.equal(notesAfter[0].h, 0.43);
  const result = await request(`/api/decks/${id}`);
  assert.equal(result.status, 200);
  const restored = new Y.Doc();
  Y.applyUpdate(restored, fromBase64((await result.json()).state));
  assert.deepEqual(readSharedDeck(restored), expected);
  restored.destroy();
});
test("rejects foreign WebSocket origins and invalid updates, without breaking other works", async () => {
  const id = await create();
  const ws = new WebSocket(
    `${base.replace("http", "ws")}/api/decks/${id}/live`,
    { headers: { Origin: "http://evil.test", Cookie: alice } },
  );
  await new Promise<void>((done, fail) => {
    ws.on("unexpected-response", (_req, response) => {
      assert.equal(response.statusCode, 403);
      response.resume();
      ws.terminate();
      done();
    });
    ws.on("error", () => {});
    setTimeout(() => fail(new Error("upgrade timeout")), 2000).unref();
  });
  const peer = await connect(id, alice);
  peer.ws.send("not-json");
  await until(() => peer.messages.some((m) => m.type === "error"));
  assert.equal((await request("/healthz", "GET", undefined, "")).status, 200);
  peer.ws.terminate();
  peer.doc.destroy();
});
test("sign-out revokes active sockets and persisted session access", async () => {
  const cookie = await signIn("eve");
  const response = await request(
    "/api/decks",
    "POST",
    { version: 1, title: "Eve", slides: [blank(0, 0)] },
    cookie,
  );
  const id = (await response.json()).id;
  const peer = await connect(id, cookie),
    closed = once(peer.ws, "close");
  await request("/api/logout", "POST", undefined, cookie);
  assert.equal((await closed)[0], 4001);
  assert.equal(
    (await request(`/api/decks/${id}`, "GET", undefined, cookie)).status,
    401,
  );
  peer.doc.destroy();
});

test("host grants are enforced on live edits; read-only guests can comment but cannot change settings or other authors' notes", async () => {
  const id = await create();
  const made = await request(`/api/decks/${id}/invite`, "POST");
  const token = new URL((await made.json()).url).searchParams.get("join");
  await acceptAndApprove(request, id, token, bob, alice);
  const initial = (await (
    await request(`/api/decks/${id}`, "GET", undefined, bob)
  ).json()) as any;
  assert.equal(initial.access.mode, "none");
  const deck = sample(),
    first = deck.slides[0];
  const state = new Y.Doc();
  Y.applyUpdate(state, fromBase64(initial.state));
  const current = readSharedDeck(state),
    own = current.slides[0],
    protectedSlide = current.slides[1];
  const setting = {
    mode: "scoped",
    comment: true,
    rows: [{ sheetId: "main", index: 1 }],
    columns: [{ sheetId: "main", index: 2 }],
    slides: [
      own.id,
      ...Array.from(
        { length: 999 },
        (_, i) => `unused-${String(i).padStart(70, "0")}`,
      ),
    ],
  };
  assert.equal(
    (await request(`/api/decks/${id}/members/bob`, "PATCH", setting, bob))
      .status,
    404,
  );
  assert.equal(
    (await request(`/api/decks/${id}/members/alice`, "PATCH", setting)).status,
    400,
  );
  const note = await request(
    `/api/decks/${id}/comments`,
    "POST",
    { slide: own.id, text: "いいね", x: 0.3, y: 0.4 },
    bob,
  );
  assert.equal(note.status, 200);
  const notes = (await (
    await request(`/api/decks/${id}/comments`)
  ).json()) as any;
  assert.equal(notes.comments[0].name, "bob");
  assert.equal(notes.comments[0].author, "bob");
  assert.equal(
    (
      await request(`/api/decks/${id}/comments`, "POST", {
        slide: own.id,
        text: "先生の付箋",
        x: 0.7,
        y: 0.5,
      })
    ).status,
    200,
  );
  const both = (await (
    await request(`/api/decks/${id}/comments`)
  ).json()) as any;
  const hostNote = both.comments.find((c: any) => c.author === "alice");
  const edited = {
    slide: own.id,
    text: "直接編集した付箋",
    x: 0.12,
    y: 0.22,
    color: "#ffd9e3",
    w: 0.38,
    h: 0.48,
  };
  const ownNoteId = notes.comments[0].id;
  const draftId = "bbbbbbbb-1234-4567-8901-123456789abc";
  assert.equal(
    (await request(`/api/decks/${id}/comments/${draftId}`, "PUT", edited, bob))
      .status,
    200,
  );
  assert.equal(
    (await request(`/api/decks/${id}/comments/${draftId}`, "PUT", edited, bob))
      .status,
    200,
  );
  const created = (await (
    await request(`/api/decks/${id}/comments`)
  ).json()) as any;
  assert.equal(created.comments.length, 3, "new drafts are created only once");
  assert.equal(
    created.comments.find((c: any) => c.id === draftId).author,
    "bob",
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${draftId}`,
        "DELETE",
        undefined,
        bob,
      )
    ).status,
    200,
  );

  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${ownNoteId}`,
        "PUT",
        edited,
        bob,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${ownNoteId}`,
        "PUT",
        edited,
        bob,
      )
    ).status,
    200,
  );
  let changed = (await (
    await request(`/api/decks/${id}/comments`)
  ).json()) as any;
  assert.equal(changed.comments.length, 2, "retry must not create duplicates");
  const styled = changed.comments.find((c: any) => c.id === ownNoteId);
  assert.equal(styled.color, "#ffd9e3");
  assert.equal(styled.w, 0.38);
  assert.equal(styled.h, 0.48);

  assert.equal(
    changed.comments.find((c: any) => c.id === ownNoteId).text,
    edited.text,
  );
  assert.equal(
    changed.comments.find((c: any) => c.id === ownNoteId).x,
    edited.x,
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${hostNote.id}`,
        "PUT",
        edited,
        bob,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/comments/${ownNoteId}`, "PUT", {
        ...edited,
        text: "先生からの補足",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/comments/${ownNoteId}`, "PUT", {
        slide: own.id,
        text: "旧クライアントの編集",
        x: 0.2,
        y: 0.3,
      })
    ).status,
    200,
  );
  changed = (await (await request(`/api/decks/${id}/comments`)).json()) as any;
  assert.equal(
    changed.comments.find((c: any) => c.id === ownNoteId).author,
    "bob",
    "host editing preserves authorship",
  );
  assert.equal(
    changed.comments.find((c: any) => c.id === ownNoteId).color,
    "#ffd9e3",
  );
  for (const style of [{ color: "bad" }, { w: 0.81 }, { h: 0.1 }])
    assert.equal(
      (
        await request(`/api/decks/${id}/comments/${ownNoteId}`, "PUT", {
          ...edited,
          ...style,
        })
      ).status,
      400,
    );

  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${ownNoteId}`,
        "PUT",
        { ...edited, text: "", x: 2 },
        bob,
      )
    ).status,
    400,
  );

  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${hostNote.id}`,
        "DELETE",
        undefined,
        bob,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments/${notes.comments[0].id}`,
        "DELETE",
        undefined,
        bob,
      )
    ).status,
    200,
  );
  const peer = await connect(id, bob);
  assert.equal(
    (await request(`/api/decks/${id}/members/bob`, "PATCH", setting)).status,
    200,
  );
  await until(() => peer.messages.some((m) => m.type === "access"));
  const vector = Y.encodeStateVector(peer.doc);
  sharedText(peer.doc, own.id, own.elements[0].id)!.insert(0, "allowed");
  peer.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "allowed",
      update: toBase64(Y.encodeStateAsUpdate(peer.doc, vector)),
    }),
  );
  await until(() =>
    peer.messages.some((m) => m.type === "ack" && m.id === "allowed"),
  );
  const badVector = Y.encodeStateVector(peer.doc);
  sharedText(
    peer.doc,
    protectedSlide.id,
    protectedSlide.elements[0].id,
  )!.insert(0, "forbidden");
  peer.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "bad",
      update: toBase64(Y.encodeStateAsUpdate(peer.doc, badVector)),
    }),
  );
  await until(() =>
    peer.messages.some((m) => m.type === "error" && m.code === "forbidden"),
  );
  const saved = (await (await request(`/api/decks/${id}`)).json()) as any;
  const check = new Y.Doc();
  Y.applyUpdate(check, fromBase64(saved.state));
  assert.ok(
    sharedText(check, own.id, own.elements[0].id)!
      .toString()
      .startsWith("allowed"),
  );
  assert.ok(
    !sharedText(check, protectedSlide.id, protectedSlide.elements[0].id)!
      .toString()
      .includes("forbidden"),
  );
  const live = await connect(id, bob);
  assert.equal(
    (
      await request(`/api/decks/${id}/members/bob`, "PATCH", {
        ...setting,
        mode: "none",
        comment: false,
      })
    ).status,
    200,
  );

  assert.equal(
    (await request(`/api/decks/${id}/comments/${draftId}`, "PUT", edited, bob))
      .status,
    403,
    "revoked comment permission also prevents updates",
  );
  const v = Y.encodeStateVector(live.doc);
  sharedText(live.doc, own.id, own.elements[0].id)!.insert(0, "revoked");
  live.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "revoked",
      update: toBase64(Y.encodeStateAsUpdate(live.doc, v)),
    }),
  );
  await until(() =>
    live.messages.some((m) => m.type === "error" && m.code === "forbidden"),
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments`,
        "POST",
        { slide: own.id, text: "blocked", x: 0, y: 0 },
        bob,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/assets`,
        "POST",
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        bob,
      )
    ).status,
    403,
  );
  peer.doc.destroy();
  live.doc.destroy();
  state.destroy();
  check.destroy();
});

test("pre-shared verified emails claim ordered row grants without an invite, preserve invite grants, update live and revoke without resurrection", async () => {
  const id = await create();
  const grant = (row: number) => ({
    mode: "scoped",
    comment: true,
    rows: [{ sheetId: "main", index: row }],
    columns: [],
    slides: [],
  });
  const preset = {
    recipients: [
      { email: "STUDENT-80@example.test", access: grant(0) },
      { email: "student-81@example.test", access: grant(1) },
    ],
  };
  const added = await request(`/api/decks/${id}/recipients`, "POST", preset);
  assert.equal(added.status, 200, await added.clone().text());
  const list = ((await added.json()) as any).recipients;
  assert.deepEqual(
    list.map((r: any) => r.email),
    ["student-80@example.test", "student-81@example.test"],
  );
  assert.ok(list.every((r: any) => !r.userId));
  const rowNames = (await (
    await request(`/api/decks/${id}/row-accounts`)
  ).json()) as any;
  assert.deepEqual(rowNames.rows, {
    main: { 0: ["student-80"], 1: ["student-81"] },
  });
  assert.ok(!JSON.stringify(rowNames).includes("example.test"));

  const outsider = await signIn("student-82");
  assert.ok(
    !(
      (await (
        await request("/api/decks", "GET", undefined, outsider)
      ).json()) as any
    ).decks.some((d: any) => d.id === id),
  );
  assert.equal(
    (await request(`/api/decks/${id}/recipients`, "GET", undefined, outsider))
      .status,
    404,
  );
  assert.equal(
    (await request(`/api/decks/${id}/row-accounts`, "GET", undefined, outsider))
      .status,
    404,
  );
  assert.equal(
    (await request(`/api/decks/${id}/recipients`, "POST", preset, outsider))
      .status,
    404,
  );
  const a = await signIn("student-80"),
    b = await signIn("student-81");
  assert.ok(
    (
      (await (await request("/api/decks", "GET", undefined, a)).json()) as any
    ).decks.some((d: any) => d.id === id),
  );
  assert.deepEqual(
    (
      (await (
        await request(`/api/decks/${id}`, "GET", undefined, a)
      ).json()) as any
    ).access.rows,
    grant(0).rows,
  );
  const invitation = await request(`/api/decks/${id}/invite`, "POST");
  const token = new URL(
    ((await invitation.json()) as any).url,
  ).searchParams.get("join");
  assert.equal(
    (await request(`/api/invites/${token}/accept`, "POST", undefined, b))
      .status,
    200,
  );
  assert.deepEqual(
    (
      (await (
        await request(`/api/decks/${id}`, "GET", undefined, b)
      ).json()) as any
    ).access.rows,
    grant(1).rows,
  );
  const first = await connect(id, a),
    second = await connect(id, b),
    deck = readSharedDeck(first.doc),
    slide = deck.slides[0];
  const v = Y.encodeStateVector(first.doc);
  sharedText(first.doc, slide.id, slide.elements[0].id)!.insert(0, "my row ");
  first.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "own-row",
      update: toBase64(Y.encodeStateAsUpdate(first.doc, v)),
    }),
  );
  await until(() =>
    first.messages.some((m) => m.type === "ack" && m.id === "own-row"),
  );
  await until(() =>
    sharedText(second.doc, slide.id, slide.elements[0].id)!
      .toString()
      .startsWith("my row"),
  );
  const bad = Y.encodeStateVector(second.doc);
  sharedText(second.doc, slide.id, slide.elements[0].id)!.insert(
    0,
    "other row ",
  );
  second.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "other-row",
      update: toBase64(Y.encodeStateAsUpdate(second.doc, bad)),
    }),
  );
  await until(() =>
    second.messages.some((m) => m.type === "error" && m.code === "forbidden"),
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/recipients`, "POST", {
        recipients: [{ email: "student-80@example.test", access: grant(1) }],
      })
    ).status,
    200,
  );
  await until(() =>
    first.messages.some(
      (m) => m.type === "access" && m.access.rows[0]?.index === 1,
    ),
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/members/student-80`, "PATCH", {
        ...grant(0),
        mode: "all",
      })
    ).status,
    200,
  );
  let current = (
    (await (await request(`/api/decks/${id}/recipients`)).json()) as any
  ).recipients;
  assert.equal(current[0].access.mode, "all");
  assert.equal(
    (await request(`/api/decks/${id}/members/student-80`, "DELETE")).status,
    200,
  );
  assert.ok(
    !(
      (await (await request("/api/decks", "GET", undefined, a)).json()) as any
    ).decks.some((d: any) => d.id === id),
  );
  await acceptAndApprove(request, id, token, a, alice);
  assert.equal(
    (
      (await (
        await request(`/api/decks/${id}`, "GET", undefined, a)
      ).json()) as any
    ).access.mode,
    "none",
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/recipients`, "POST", {
        recipients: [{ email: "student-83@example.test", access: grant(0) }],
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/recipients/${encodeURIComponent("student-83@example.test")}`,
        "DELETE",
      )
    ).status,
    200,
  );
  const removed = await signIn("student-83");
  assert.ok(
    !(
      (await (
        await request("/api/decks", "GET", undefined, removed)
      ).json()) as any
    ).decks.some((d: any) => d.id === id),
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/recipients`, "POST", {
        recipients: [{ email: "alice@example.test", access: grant(0) }],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/api/decks/${id}/recipients`, "POST", {
        recipients: [
          { email: "student-84@example.test", access: grant(0) },
          { email: "invalid", access: grant(0) },
        ],
      })
    ).status,
    400,
  );
  current = (
    (await (await request(`/api/decks/${id}/recipients`)).json()) as any
  ).recipients;
  assert.deepEqual(
    current.map((r: any) => r.email),
    ["student-81@example.test"],
  );
  first.doc.destroy();
  second.doc.destroy();
  await app.close();
  await start();
  const restored = (
    (await (await request(`/api/decks/${id}/recipients`)).json()) as any
  ).recipients;
  assert.deepEqual(restored, current);
  assert.deepEqual(
    (
      (await (
        await request(`/api/decks/${id}`, "GET", undefined, b)
      ).json()) as any
    ).access.rows,
    grant(1).rows,
  );
});

test("legacy row grants follow a host reorder, protected edits and obsolete clients are rejected", async () => {
  const id = await create();
  await invite(id, bob);
  const access = {
    mode: "scoped",
    comment: true,
    rows: [{ sheetId: "main", index: 0 }],
    columns: [],
    slides: [],
  };
  assert.equal(
    (await request(`/api/decks/${id}/members/bob`, "PATCH", access)).status,
    200,
  );
  const host = await connect(id, alice),
    guest = await connect(id, bob);
  const before = readSharedDeck(host.doc),
    own = before.slides.find((s) => s.y === 0)!,
    protectedPage = before.slides.find((s) => s.y === 1)!;
  const vector = Y.encodeStateVector(host.doc);
  applyDeckChange(host.doc, before, swapRowGroups(before, 0, 1));
  host.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "reorder",
      update: toBase64(Y.encodeStateAsUpdate(host.doc, vector)),
    }),
  );
  await until(() =>
    host.messages.some((m) => m.type === "ack" && m.id === "reorder"),
  );
  await until(
    () =>
      readSharedDeck(guest.doc).slides.find((s) => s.id === own.id)?.y === 1,
  );
  let v = Y.encodeStateVector(guest.doc);
  sharedText(guest.doc, own.id, own.elements[0].id)!.insert(0, "担当のまま");
  guest.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "own",
      update: toBase64(Y.encodeStateAsUpdate(guest.doc, v)),
    }),
  );
  await until(() =>
    guest.messages.some((m) => m.type === "ack" && m.id === "own"),
  );
  v = Y.encodeStateVector(guest.doc);
  sharedText(guest.doc, protectedPage.id, protectedPage.elements[0].id)!.insert(
    0,
    "不許可",
  );
  guest.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "forbidden",
      update: toBase64(Y.encodeStateAsUpdate(guest.doc, v)),
    }),
  );
  await until(() => guest.messages.some((m) => m.code === "forbidden"));
  const persisted = (await (await request(`/api/decks/${id}`)).json()) as {
    state: string;
  };
  const doc = new Y.Doc();
  Y.applyUpdate(doc, fromBase64(persisted.state));
  assert.equal(readSharedDeck(doc).sheets![0].rowIds!["1"], "0");
  assert.ok(
    sharedText(doc, own.id, own.elements[0].id)!
      .toString()
      .includes("担当のまま"),
  );
  assert.ok(
    !sharedText(doc, protectedPage.id, protectedPage.elements[0].id)!
      .toString()
      .includes("不許可"),
  );
  const obsolete = await connect(id, alice);
  obsolete.ws.send(
    JSON.stringify({
      type: "update",
      id: "old-client",
      protocol: 4,
      update: toBase64(Y.encodeStateAsUpdate(obsolete.doc)),
    }),
  );
  await until(() =>
    obsolete.messages.some(
      (m) => m.type === "error" && m.message.includes("再読み込み"),
    ),
  );
  assert.ok(!obsolete.messages.some((m) => m.type === "ack"));
  for (const client of [host, guest, obsolete]) {
    client.ws.close();
    client.doc.destroy();
  }
  doc.destroy();
});

test("full backups restore only into private new works, preserve photos and notes, and require explicit sharing", async () => {
  const id = await create();
  await invite(id, bob);
  const host = await connect(id, alice);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    "base64",
  );
  const asset = (await (
    await request(`/api/decks/${id}/assets`, "POST", png)
  ).json()) as { src: string };
  const before = readSharedDeck(host.doc),
    deck = structuredClone(swapRowGroups(before, 0, 1));
  deck.slides[0].elements.push({
    id: "backup-photo",
    type: "image",
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    src: asset.src,
  });
  const vector = Y.encodeStateVector(host.doc);
  applyDeckChange(host.doc, before, deck);
  host.ws.send(
    JSON.stringify({
      type: "update",
      protocol: COLLABORATION_PROTOCOL,
      id: "backup-photo",
      update: toBase64(Y.encodeStateAsUpdate(host.doc, vector)),
    }),
  );
  await until(() =>
    host.messages.some((m) => m.type === "ack" && m.id === "backup-photo"),
  );
  const grant = {
    mode: "scoped",
    comment: true,
    rows: [{ sheetId: "main", index: 1, axisId: "0" }],
    columns: [],
    slides: [],
  };
  assert.equal(
    (await request(`/api/decks/${id}/members/bob`, "PATCH", grant)).status,
    200,
  );
  assert.equal(
    (
      await request(
        `/api/decks/${id}/comments`,
        "POST",
        {
          slide: deck.slides[0].id,
          text: "感想",
          x: 0.3,
          y: 0.4,
          color: "#aaddff",
          w: 0.4,
          h: 0.5,
        },
        bob,
      )
    ).status,
    200,
  );
  assert.equal(
    (await request(`/api/decks/${id}/backup`, "GET", undefined, bob)).status,
    404,
  );
  const backup = (await (
    await request(`/api/decks/${id}/backup`)
  ).json()) as any;
  assert.equal(backup.format, "vhslide-backup");
  assert.equal(
    backup.deck.slides
      .flatMap((s: any) => s.elements)
      .filter((e: any) => e.type === "image").length,
    1,
  );
  assert.equal(backup.comments[0].text, "感想");
  assert.equal(backup.comments[0].author, undefined);
  assert.equal(backup.sharing[0].access.rows[0].axisId, "0");
  assert.equal(
    (
      await request(`/api/decks/${id}/restore`, "POST", {
        snapshot: backup,
        applySharing: false,
      })
    ).status,
    409,
  );
  async function prepare() {
    const response = await request("/api/restores", "POST", {
      title: backup.deck.title,
    });
    assert.equal(response.status, 201);
    const result = (await response.json()) as { id: string };
    assert.ok((await request(`/api/decks/${result.id}`)).status >= 400);
    assert.ok(
      (await request(`/api/decks/${result.id}/invite`, "POST")).status >= 400,
    );
    const saved = (await (
      await request(`/api/decks/${result.id}/assets`, "POST", png)
    ).json()) as { src: string };
    const snapshot = structuredClone(backup);
    snapshot.deck.slides
      .flatMap((s: any) => s.elements)
      .filter((e: any) => e.type === "image")
      .forEach((e: any) => (e.src = saved.src));
    return { id: result.id, snapshot, src: saved.src };
  }
  const first = await prepare();
  assert.ok(
    (
      await request(`/api/decks/${first.id}/restore`, "POST", {
        snapshot: backup,
        applySharing: false,
      })
    ).status >= 400,
  );
  const completed = await request(`/api/decks/${first.id}/restore`, "POST", {
    snapshot: first.snapshot,
    applySharing: false,
  });
  assert.equal(completed.status, 200, await completed.text());
  assert.equal(
    (await request(`/api/decks/${first.id}/restore`, "DELETE")).status,
    409,
  );
  assert.equal(
    (
      await request(`/api/decks/${first.id}/restore`, "POST", {
        snapshot: first.snapshot,
        applySharing: false,
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(`/api/decks/${first.id}`, "GET", undefined, bob)).status,
    404,
  );
  const restored = (await (
    await request(`/api/decks/${first.id}/backup`)
  ).json()) as any;
  assert.deepEqual(restored.deck, first.snapshot.deck);
  assert.equal(restored.comments[0].color, "#aaddff");
  assert.equal(restored.comments[0].created, backup.comments[0].created);
  assert.ok(restored.comments[0].authorName.endsWith("（復元）"));
  assert.equal(restored.sharing.length, 0);
  const photo = await request(first.src);
  assert.equal(photo.status, 200);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), png);
  const second = await prepare();
  assert.equal(
    (
      await request(`/api/decks/${second.id}/restore`, "POST", {
        snapshot: second.snapshot,
        applySharing: true,
      })
    ).status,
    200,
  );
  const joined = (await (
    await request(`/api/decks/${second.id}`, "GET", undefined, bob)
  ).json()) as any;
  assert.deepEqual(joined.access, grant);
  const sourceNow = (await (
    await request(`/api/decks/${id}/backup`)
  ).json()) as any;
  assert.deepEqual(sourceNow.deck, backup.deck);
  assert.deepEqual(sourceNow.comments, backup.comments);
  const cancelled = await prepare();
  assert.equal(
    (await request(`/api/decks/${cancelled.id}/restore`, "DELETE")).status,
    200,
  );
  assert.equal((await request(`/api/decks/${cancelled.id}`)).status, 404);
  host.ws.close();
  host.doc.destroy();
});

test("revision checkpoints and durable idempotent restore jobs survive restart and cancellation races", async () => {
  const { exerciseBackupProtocol } =
    await import("../support/backup-protocol.ts");
  const owner = await signIn("student-971"),
    guest = await signIn("student-972");
  await exerciseBackupProtocol(
    async (path, method = "GET", value, cookie = owner, headers = {}) =>
      fetch(base + path, {
        method,
        headers: { Origin: origin, Cookie: cookie, ...headers },
        ...(value === undefined
          ? {}
          : {
              body:
                value instanceof Uint8Array
                  ? new Uint8Array(value).buffer
                  : JSON.stringify(value),
            }),
      }),
    owner,
    guest,
    async () => {
      await app.close();
      await start();
    },
    async (id) => {
      const p = await connect(id, owner),
        before = readSharedDeck(p.doc),
        after = structuredClone(before),
        vector = Y.encodeStateVector(p.doc);
      after.slides[0].title = "変更";
      applyDeckChange(p.doc, before, after);
      p.ws.send(
        JSON.stringify({
          type: "update",
          protocol: COLLABORATION_PROTOCOL,
          id: "protocol-test",
          update: toBase64(Y.encodeStateAsUpdate(p.doc, vector)),
        }),
      );
      await until(() =>
        p.messages.some((m) => m.type === "ack" && m.id === "protocol-test"),
      );
      p.ws.close();
      p.doc.destroy();
    },
  );
});

test("an interrupted image reservation cannot finalize before its bytes are recovered", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { imageId, digestBytes } = await import("../../src/backupProtocol.ts");
  const { backupSnapshot } = await import("../../src/backupData.ts");
  const owner = await signIn("student-973");
  const created = await request(
      "/api/restores",
      "POST",
      { title: "予約の復旧" },
      owner,
    ),
    id = (await created.json()).id;
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    "base64",
  );
  const hash = await digestBytes(png),
    asset = await imageId(id, hash);
  // Simulate a crash after quota reservation but before storage.put completes.
  const sql = new DatabaseSync(join(directory, "vhslide.sqlite"));
  sql
    .prepare("INSERT INTO assets VALUES(?,?,?,?,?,?)")
    .run(asset, id, "student-973", "image/png", png.length, null);
  sql.exec(
    "CREATE TABLE IF NOT EXISTS restore_uploads(asset TEXT PRIMARY KEY,ready INTEGER NOT NULL)",
  );
  sql.prepare("INSERT INTO restore_uploads VALUES(?,0)").run(asset);
  sql.close();
  const slide = blank(0, 0);
  slide.elements.push({
    id: "pending-photo",
    type: "image",
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    src: `/api/decks/${id}/assets/${asset}`,
  });
  const snapshot = backupSnapshot(
      { version: 1, title: "予約の復旧", slides: [slide] },
      [],
      [],
      [],
    ),
    body = { snapshot, applySharing: false };
  const incomplete = await request(
    `/api/decks/${id}/restore`,
    "POST",
    body,
    owner,
  );
  assert.equal(
    incomplete.status,
    400,
    "a quota row alone is not a saved image",
  );
  assert.equal(
    (
      await (
        await request(`/api/restores/${id}`, "GET", undefined, owner)
      ).json()
    ).status,
    "uploading",
  );
  const recovered = await fetch(`${base}/api/decks/${id}/assets`, {
    method: "POST",
    headers: { Origin: origin, Cookie: owner, "X-Restore-Image": hash },
    body: png,
  });
  assert.equal(recovered.status, 201, await recovered.clone().text());
  assert.equal((await recovered.json()).src, slide.elements[0].src);
  assert.equal(
    (await request(`/api/decks/${id}/restore`, "POST", body, owner)).status,
    200,
  );
});

test("learning versions, deletion checkpoints and work trash enforce ownership and survive restart", async () => {
  const { exerciseLearningFeatures } =
    await import("../support/learning-features.ts");
  const owner = await signIn("student-90"),
    guest = await signIn("student-91");
  await exerciseLearningFeatures(
    request,
    owner,
    guest,
    async () => {
      await app.close();
      await start();
    },
    async (id) => {
      const peer = await connect(id, owner),
        before = readSharedDeck(peer.doc),
        after = structuredClone(before),
        vector = Y.encodeStateVector(peer.doc);
      after.slides = after.slides.filter((s) => s.y === 0);
      applyDeckChange(peer.doc, before, after);
      peer.ws.send(
        JSON.stringify({
          type: "update",
          protocol: COLLABORATION_PROTOCOL,
          id: "history-delete",
          update: toBase64(Y.encodeStateAsUpdate(peer.doc, vector)),
        }),
      );
      await until(() =>
        peer.messages.some(
          (m) => m.type === "ack" && m.id === "history-delete",
        ),
      );
      peer.ws.close();
      peer.doc.destroy();
    },
  );
});

test("a failed permanent deletion cannot be untrashed and can be retried after restart", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const owner = await signIn("student-94"),
    book = sample();
  book.slides[0].elements.push({
    id: "purge-photo",
    type: "image",
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
  });
  const r = await request("/api/decks", "POST", book, owner),
    { id } = await r.json();
  assert.equal(r.status, 201);
  assert.equal(
    (await request(`/api/decks/${id}/trash`, "POST", undefined, owner)).status,
    200,
  );
  const sql = new DatabaseSync(join(directory, "vhslide.sqlite"));
  try {
    sql.exec(
      `CREATE TRIGGER purge_failure BEFORE DELETE ON decks WHEN OLD.id='${id}' BEGIN SELECT RAISE(ABORT,'injected purge failure'); END;`,
    );
    assert.equal(
      (await request(`/api/decks/${id}`, "DELETE", undefined, owner)).status,
      500,
    );
    assert.equal(
      (await request(`/api/decks/${id}/untrash`, "POST", undefined, owner))
        .status,
      409,
    );
    await app.close();
    await start();
    assert.equal(
      (await request(`/api/decks/${id}/untrash`, "POST", undefined, owner))
        .status,
      409,
    );
    const trash = await (
      await request("/api/trash", "GET", undefined, owner)
    ).json();
    assert.equal(trash.decks.find((d: any) => d.id === id).purging, 1);
    sql.exec("DROP TRIGGER purge_failure");
    assert.equal(
      (await request(`/api/decks/${id}`, "DELETE", undefined, owner)).status,
      200,
    );
  } finally {
    sql.close();
  }
});

test("invitation approval gates private data, survives restart, supports checked batches and refuses revoked admission replay", async () => {
  const teacher = await signIn("student-96"),
    a = await signIn("student-97"),
    b = await signIn("student-98"),
    c = await signIn("student-99");
  await exerciseJoinApprovals(request, teacher, [a, b, c], async () => {
    await app.close();
    await start();
  });
});

test("deleted media is private; live references and uploads work, forged resurrection is denied, host recovery survives restart", async () => {
  const host = await signIn("student-110"),
    editor = await signIn("student-111"),
    viewer = await signIn("student-112");
  await exerciseDeletedMedia(
    request,
    host,
    editor,
    viewer,
    async () => {
      await app.close();
      await start();
    },
    async (id, cookie, change, allowed) => {
      const peer = await connect(id, cookie);
      try {
        const before = readSharedDeck(peer.doc),
          vector = Y.encodeStateVector(peer.doc);
        applyDeckChange(peer.doc, before, change(before));
        const key = crypto.randomUUID();
        peer.ws.send(
          JSON.stringify({
            type: "update",
            protocol: COLLABORATION_PROTOCOL,
            id: key,
            update: toBase64(Y.encodeStateAsUpdate(peer.doc, vector)),
          }),
        );
        await until(() =>
          peer.messages.some(
            (m) => m.type === "error" || (m.type === "ack" && m.id === key),
          ),
        );
        if (allowed)
          assert.ok(
            peer.messages.some((m) => m.type === "ack" && m.id === key),
            JSON.stringify(peer.messages),
          );
        else {
          assert.ok(
            peer.messages.some(
              (m) => m.type === "error" && m.code === "forbidden",
            ),
          );
          assert.match(
            peer.messages.find((m) => m.type === "error").message,
            /ホスト/,
          );
        }
      } finally {
        peer.ws.terminate();
        peer.doc.destroy();
      }
    },
  );
});

test("host follow state validates host, initiator, target and session without editing the work", async () => {
  await exerciseHostFollow({
    create,
    join: invite,
    connect,
    owner: alice,
    guest: bob,
  });
});

test("host follow 40 live connections P95 target", async () => {
  await measureHostFollow40(
    { create, join: invite, connect, owner: alice, guest: bob },
    "Node",
  );
});

test("surveys enforce host-only results, private answers, validation, closing and durable restart", async () => {
  const id = await create();
  await invite(id, bob);
  const other = await create();
  await exerciseSurveys(request, id, other, alice, bob, eve, async () => {
    await app.close();
    await start();
  });
});

test("webbing maps share one map, enforce authorship and edit locks, and persist across restart", async () => {
  const id = await create();
  await invite(id, bob);
  const other = await create();
  await exerciseWebbing(request, id, other, alice, bob, eve, async () => {
    await app.close();
    await start();
  });
});

test("thinking tools place per-scene points, keep individual and class points per-student, share group points inside the group and persist across restart", async () => {
  const id = await create();
  await invite(id, bob);
  const carol = await signIn("student-974");
  await invite(id, carol);
  const other = await create();
  await exerciseThinking(
    request,
    id,
    other,
    alice,
    bob,
    eve,
    async () => {
      await app.close();
      await start();
    },
    carol,
  );
  await exerciseThinkingBoards(request, id, alice, bob, carol);
});

test("deck poll returns only the features whose version moved", async () => {
  const id = await create();
  await invite(id, bob);
  await exerciseDeckPoll(request, id, alice, bob, eve);
});

test("gallery counts report per-slide answer numbers for the host", async () => {
  const id = await create();
  await invite(id, bob);
  await exerciseGalleryCounts(request, id, alice, bob, eve);
});

test("scoped edits survive multi-client field order reconstruction and reconnect, while protected changes stay denied", async () => {
  const id = await create();
  await invite(id, bob);
  await exercisePermissionOrder(request, connect, id, alice, bob);
});

test("worksheets isolate accounts, enforce membership, validate fields and persist across restart", async () => {
  const id = await create();
  await invite(id, bob);
  const other = await create();
  await exerciseWorksheets(request, id, other, alice, bob, eve, async () => {
    await app.close();
    await start();
  });
});

test("worksheet drawing answers near the per-answer maximum still save", async () => {
  const id = await create();
  await exerciseWorksheetBigAnswer(request, id, alice, async () => {
    await app.close();
    await start();
  });
});

test("user apps register, upload, serve isolated and stay per-account", async () => {
  const appsOwner = await signIn("student-901");
  const appsOther = await signIn("student-902");
  await exerciseUserApps(request, appsOwner, appsOther);
});

test("embedded apps save into answer fields only through the existing answer path; bridge and docs are served", async () => {
  const id = await create();
  await invite(id, bob);
  await exerciseEmbedAnswers(
    request,
    (path, method = "GET") => fetch(base + path, { method }),
    origin,
    id,
    alice,
    bob,
    eve,
  );
});

test("embedded apps' in-progress states are per respondent, readable only by them and the host", async () => {
  const id = await create();
  await invite(id, bob);
  const classmate = await signIn("student-951");
  await invite(id, classmate);
  const other = await create();
  await exerciseEmbedStates(request, id, other, alice, bob, classmate, eve);
  // A permanent deletion removes the deck's states with it.
  const { DatabaseSync } = await import("node:sqlite");
  const count = () => {
    const sql = new DatabaseSync(join(directory, "vhslide.sqlite"));
    try {
      return (
        sql
          .prepare("SELECT COUNT(*) AS n FROM embed_states WHERE deck=?")
          .get(id) as { n: number }
      ).n;
    } finally {
      sql.close();
    }
  };
  assert.equal(count(), 1);
  assert.equal(
    (await request(`/api/decks/${id}`, "DELETE", undefined, alice)).status,
    200,
  );
  assert.equal(count(), 0);
  assert.equal(
    (await request(`/api/decks/${id}/embed-states/app-1`, "GET", undefined, bob))
      .status,
    404,
  );
});

test("worksheet copy and merge move fields and answers between sheets", async () => {
  const id = await create();
  await invite(id, bob);
  const other = await create();
  await exerciseWorksheetMerge(request, id, other, alice, bob, eve, async () => {
    await app.close();
    await start();
  });
});

test("free-edit slides keep saves off the shared counter and the deck, and share blobs with deck assets", async () => {
  const id = await create();
  await invite(id, bob);
  const carol = await signIn("student-977");
  await invite(id, carol);
  const other = await create();
  const usage = async () =>
    ((await (await request("/api/usage", "GET", undefined, alice)).json())
      .used as number) ?? 0;
  const watch = async (deck: string, cookie: string) => {
    const peer = await connect(deck, cookie);
    return {
      messages: peer.messages,
      close: () => {
        peer.ws.terminate();
        peer.doc.destroy();
      },
    };
  };
  await exerciseEditSlides(request, id, other, alice, bob, carol, usage, watch);
});

test("the config offers the introduction page unless the environment turns it off", async () => {
  const config = async () => (await (await request("/api/config")).json()) as any;
  assert.equal((await config()).introPage, true);
  await app.close();
  await start({ introPage: false });
  assert.equal((await config()).introPage, false);
  await app.close();
  await start();
});
