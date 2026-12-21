import { idleFollow, transitionFollow, publicFollow } from "./hostFollow";
import { addGuestPage } from "./guestPages";
import { blank, parseDeck } from "./model";
import { applyDeckChange } from "./sharedDeck";
import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { sample } from "./model";
import { createSharedDeck, readSharedDeck, sharedText } from "./sharedDeck";
import { applyAuthorizedUpdate } from "./authorizeUpdate";
import {
  defaultAccess,
  parseAccess,
  canEdit,
  assertDeckAccess,
  AccessError,
} from "./permissions";
const all = { ...defaultAccess(), mode: "all" as const };
function change(doc: Y.Doc, operation: (doc: Y.Doc) => void) {
  const client = new Y.Doc();
  Y.applyUpdate(client, Y.encodeStateAsUpdate(doc));
  readSharedDeck(client);
  const vector = Y.encodeStateVector(client);
  operation(client);
  const update = Y.encodeStateAsUpdate(client, vector),
    candidate = new Y.Doc();
  Y.applyUpdate(candidate, Y.encodeStateAsUpdate(doc));
  return { update, candidate, client };
}
describe("host and scoped editing", () => {
  it("separates sheets, combines row/column/page grants, and rejects malformed permission input", () => {
    const s = sample().slides[0],
      access = {
        ...defaultAccess(),
        mode: "scoped" as const,
        rows: [{ sheetId: "main", index: 0 }],
        slides: ["chosen"],
      };
    expect(canEdit(access, s)).toBe(true);
    expect(canEdit(access, { ...s, sheetId: "other" })).toBe(false);
    expect(canEdit(access, { ...s, id: "chosen", sheetId: "other" })).toBe(
      true,
    );
    expect(() =>
      parseAccess({ ...access, rows: [{ sheetId: "main", index: -1 }] }),
    ).toThrow();
    expect(() => parseAccess({ ...access, mode: "owner" })).toThrow();
  });
  it("accepts authorized rich text but denies changes to protected text and mixed batches", () => {
    const deck = sample(),
      doc = createSharedDeck(deck),
      s = deck.slides[0],
      locked = deck.slides[1];
    const access = {
      ...defaultAccess(),
      mode: "scoped" as const,
      slides: [s.id],
    };
    const edit = change(doc, (c) =>
      sharedText(c, s.id, s.elements[0].id)!.insert(0, "自分"),
    );
    expect(() =>
      applyAuthorizedUpdate(doc, edit.candidate, edit.update, access, false),
    ).not.toThrow();
    const attack = change(doc, (c) => {
      sharedText(c, s.id, s.elements[0].id)!.insert(0, "自分");
      sharedText(c, locked.id, locked.elements[0].id)!.delete(0, 1);
    });
    expect(() =>
      applyAuthorizedUpdate(
        doc,
        attack.candidate,
        attack.update,
        access,
        false,
      ),
    ).toThrow();
    expect(readSharedDeck(doc)).toEqual(readSharedDeck(createSharedDeck(deck)));
  });
  it("denies deck settings even for all-slide clients, hidden roots and deferred CRDT payloads", () => {
    const deck = sample(),
      doc = createSharedDeck(deck);
    for (const operation of [
      (c: Y.Doc) => c.getText("title").insert(0, "変更"),
      (c: Y.Doc) => c.getMap("future-permissions").set("owner", true),
    ]) {
      const a = change(doc, operation);
      expect(() =>
        applyAuthorizedUpdate(doc, a.candidate, a.update, all, false),
      ).toThrow();
    }
    const client = new Y.Doc();
    Y.applyUpdate(client, Y.encodeStateAsUpdate(doc));
    readSharedDeck(client);
    const t = sharedText(
      client,
      deck.slides[0].id,
      deck.slides[0].elements[0].id,
    )!;
    t.insert(0, "first");
    const vector = Y.encodeStateVector(client);
    t.insert(1, "deferred");
    const candidate = new Y.Doc();
    Y.applyUpdate(candidate, Y.encodeStateAsUpdate(doc));
    expect(() =>
      applyAuthorizedUpdate(
        doc,
        candidate,
        Y.encodeStateAsUpdate(client, vector),
        all,
        false,
      ),
    ).toThrow();
  });
  it("denies moving granted slides into a protected range and changing other slides through grid collisions", () => {
    const deck = sample(),
      s = deck.slides[0],
      access = {
        ...defaultAccess(),
        mode: "scoped" as const,
        rows: [{ sheetId: "main", index: 0 }],
      };
    expect(() =>
      assertDeckAccess(
        deck,
        {
          ...deck,
          slides: deck.slides.map((p) => (p.id === s.id ? { ...p, y: 5 } : p)),
        },
        access,
        false,
      ),
    ).toThrow();
    const doc = createSharedDeck(deck),
      a = change(doc, (c) => {
        (c.getMap("slides").get(s.id) as Y.Map<unknown>).set("position", {
          x: 0,
          y: 1,
        });
      });
    expect(() =>
      applyAuthorizedUpdate(
        doc,
        a.candidate,
        a.update,
        { ...all, mode: "scoped", slides: [s.id] },
        false,
      ),
    ).toThrow();
  });
});

it("reserves map headings and account-name settings for the host even with full slide editing access", () => {
  const book = sample();
  book.sheets = [{ id: "main", name: "シート1" }];
  const changed = structuredClone(book);
  changed.sheets![0].rowLabels = { 0: "変更" };
  changed.sheets![0].showRowAccounts = true;
  expect(() => assertDeckAccess(book, changed, all, false)).toThrow();
  expect(() => assertDeckAccess(book, changed, all, true)).not.toThrow();
});

it("only the host changes the enforced guest display policy", () => {
  const before = sample(),
    after = { ...before, restrictGuests: true };
  expect(() => assertDeckAccess(before, after, all, false)).toThrow();
  expect(() => assertDeckAccess(before, after, all, true)).not.toThrow();
});
it("Yjs preserves the policy and rejects a guest removing it", () => {
  const book = { ...sample(), restrictGuests: true },
    doc = createSharedDeck(book);
  expect(readSharedDeck(doc).restrictGuests).toBe(true);
  const update = change(doc, (d) =>
    d.getMap("settings").set("restrictGuests", false),
  );
  expect(() =>
    applyAuthorizedUpdate(doc, update.candidate, update.update, all, false),
  ).toThrow();
  doc.destroy();
});

describe("guest page creation policy", () => {
  const book = () => ({
    version: 1 as const,
    title: "assigned",
    restrictGuests: true,
    slides: [
      ...Array.from({ length: 3 }, (_, x) => ({ ...blank(x, 0), id: `a${x}` })),
      ...Array.from({ length: 3 }, (_, x) => ({ ...blank(x, 1), id: `b${x}` })),
    ],
  });
  const row = {
    ...defaultAccess(),
    mode: "scoped" as const,
    rows: [{ sheetId: "main", index: 0 }],
  };
  it("defaults to append and inserts in the assigned row only without altering axes", () => {
    const b = book();
    const appended = addGuestPage(b, row, "main", 3, 0, "new");
    expect(appended.slides.at(-1)?.x).toBe(3);
    expect(appended.slides.slice(0, 6)).toEqual(b.slides);
    expect(() => addGuestPage(b, row, "main", 1, 0)).toThrow();
    const inserting = { ...b, guestPageCreation: "insert" as const };
    const result = addGuestPage(inserting, row, "main", 1, 0, "new");
    expect(result.slides.filter((s) => s.y === 1)).toEqual(
      b.slides.filter((s) => s.y === 1),
    );
    expect(result.slides.find((s) => s.id === "a1")?.x).toBe(2);
    expect(result.slides.find((s) => s.id === "a2")?.x).toBe(3);
    expect(result.sheets).toBeUndefined();
  });
  it("rejects disabled creation, tampered policy, middle append, protected shifts and scope escapes", () => {
    const b = book();
    expect(() =>
      addGuestPage({ ...b, guestPageCreation: "none" }, row, "main", 3, 0),
    ).toThrow();
    expect(() =>
      assertDeckAccess(b, { ...b, guestPageCreation: "insert" }, row, false),
    ).toThrow();
    expect(() =>
      assertDeckAccess(
        b,
        {
          ...b,
          slides: [
            ...b.slides.filter((s) => s.id !== "a1"),
            { ...blank(1, 0), id: "forged" },
          ],
        },
        row,
        false,
      ),
    ).toThrow();
    expect(() =>
      addGuestPage(
        { ...b, guestPageCreation: "insert" },
        { ...row, rows: [], columns: [{ sheetId: "main", index: 0 }] },
        "main",
        1,
        0,
      ),
    ).toThrow();
    expect(() =>
      addGuestPage(b, { ...row, rows: [], slides: ["a0"] }, "main", 3, 0),
    ).toThrow();
    expect(() => addGuestPage(b, row, "main", 3, 1)).toThrow();
    expect(() => addGuestPage(b, row, "main", 100, 0)).toThrow();
  });
  it("persists policy through JSON/Yjs and enforces it against forged Yjs updates", () => {
    const b = { ...book(), guestPageCreation: "none" as const };
    expect(parseDeck(JSON.stringify(b)).guestPageCreation).toBe("none");
    const server = createSharedDeck(b);
    expect(readSharedDeck(server).guestPageCreation).toBe("none");
    const fake = change(server, (client) => {
      const before = readSharedDeck(client);
      applyDeckChange(client, before, {
        ...before,
        slides: [...before.slides, { ...blank(3, 0), id: "forged" }],
      });
    });
    expect(() =>
      applyAuthorizedUpdate(server, fake.candidate, fake.update, row, false),
    ).toThrow();
    const policy = change(server, (client) =>
      client.getMap("settings").set("guestPageCreation", "insert"),
    );
    expect(() =>
      applyAuthorizedUpdate(
        server,
        policy.candidate,
        policy.update,
        row,
        false,
      ),
    ).toThrow();
    applyAuthorizedUpdate(server, policy.candidate, policy.update, all, true);
    Y.applyUpdate(server, policy.update);
    expect(readSharedDeck(server).guestPageCreation).toBe("insert");
    const approved = change(server, (client) => {
      const before = readSharedDeck(client);
      applyDeckChange(
        client,
        before,
        addGuestPage(before, row, "main", 1, 0, "inserted"),
      );
    });
    applyAuthorizedUpdate(
      server,
      approved.candidate,
      approved.update,
      row,
      false,
    );
    Y.applyUpdate(server, approved.update);
    expect(readSharedDeck(server).slides.some((s) => s.id === "inserted")).toBe(
      true,
    );
  });
  it("persists teacherFollowsEasy through JSON/Yjs and keeps it host-only (0.210.0)", () => {
    const b = {
      ...book(),
      displayMode: "easy" as const,
      teacherFollowsEasy: true,
    };
    expect(parseDeck(JSON.stringify(b)).teacherFollowsEasy).toBe(true);
    expect(
      parseDeck(JSON.stringify(book())).teacherFollowsEasy,
    ).toBeUndefined();
    expect(() =>
      parseDeck(JSON.stringify({ ...book(), teacherFollowsEasy: "yes" })),
    ).toThrow();
    const server = createSharedDeck(b);
    expect(readSharedDeck(server).teacherFollowsEasy).toBe(true);
    const before = readSharedDeck(server);
    applyDeckChange(server, before, { ...before, teacherFollowsEasy: false });
    expect(readSharedDeck(server).teacherFollowsEasy).toBe(false);
    const now = readSharedDeck(server);
    applyDeckChange(server, now, { ...now, teacherFollowsEasy: undefined });
    expect(readSharedDeck(server).teacherFollowsEasy).toBeUndefined();
    expect(server.getMap("settings").has("teacherFollowsEasy")).toBe(false);

    const deck = book();
    expect(() =>
      assertDeckAccess(deck, { ...deck, teacherFollowsEasy: true }, all, false),
    ).toThrow(AccessError);
    expect(() =>
      assertDeckAccess(deck, { ...deck, teacherFollowsEasy: true }, all, true),
    ).not.toThrow();
    const forged = change(server, (client) =>
      client.getMap("settings").set("teacherFollowsEasy", true),
    );
    expect(() =>
      applyAuthorizedUpdate(
        server,
        forged.candidate,
        forged.update,
        all,
        false,
      ),
    ).toThrow(AccessError);
    applyAuthorizedUpdate(server, forged.candidate, forged.update, all, true);
    Y.applyUpdate(server, forged.update);
    expect(readSharedDeck(server).teacherFollowsEasy).toBe(true);
  });
});

it("speaker note edits respect the same slide permissions", () => {
  const b = sample(),
    access = {
      ...defaultAccess(),
      mode: "scoped" as const,
      slides: [b.slides[0].id],
    };
  expect(() =>
    assertDeckAccess(
      b,
      {
        ...b,
        slides: b.slides.map((s, i) =>
          i ? s : { ...s, speakerNotes: "担当のメモ" },
        ),
      },
      access,
      false,
    ),
  ).not.toThrow();
  expect(() =>
    assertDeckAccess(
      b,
      {
        ...b,
        slides: b.slides.map((s, i) =>
          i === 1 ? { ...s, speakerNotes: "他の人のメモ" } : s,
        ),
      },
      access,
      false,
    ),
  ).toThrow();
});

it("follow control state rejects guests and stale sessions while retaining stable targets", () => {
  const b = sample(),
    target = { mode: "page", sheetId: "main", pageId: b.slides[0].id },
    actor = {
      host: true,
      connection: "socket-a",
      user: { id: "owner", name: "先生" },
    };
  expect(() =>
    transitionFollow(
      idleFollow(),
      { id: "a", action: "start", target },
      { ...actor, host: false },
      b,
    ),
  ).toThrow();
  const running = transitionFollow(
    idleFollow(),
    { id: "a", action: "start", target },
    actor,
    b,
    100,
    "session-a",
  );
  expect(running.active).toBe(true);
  expect(publicFollow(running)).not.toHaveProperty("controller");
  const pinned = transitionFollow(
    running,
    { id: "pin", action: "pin", sessionId: "session-a" },
    actor,
    b,
    101,
  );
  expect(pinned.active && pinned.pinned).toBe(true);
  const other = b.slides[1];
  const moved = transitionFollow(
    pinned,
    {
      id: "move",
      action: "move",
      sessionId: "session-a",
      target: {
        mode: "page",
        sheetId: other.sheetId ?? "main",
        pageId: other.id,
      },
    },
    actor,
    b,
    102,
  );
  expect(moved.active && moved.target).toEqual(target);
  const resumed = transitionFollow(
    moved,
    {
      id: "resume",
      action: "resume",
      sessionId: "session-a",
      target: {
        mode: "page",
        sheetId: other.sheetId ?? "main",
        pageId: other.id,
      },
    },
    actor,
    b,
    103,
  );
  expect(resumed.active && resumed.pinned).toBe(false);
  expect(resumed.active && resumed.target.pageId).toBe(other.id);
  // The presenting flag rides along: set at start, updated by any
  // later command that carries it, kept when a command omits it.
  const presenting = transitionFollow(
    idleFollow(),
    { id: "b", action: "start", target, presenting: true },
    actor,
    b,
    200,
    "session-b",
  );
  expect(presenting.active && presenting.presenting).toBe(true);
  const kept = transitionFollow(
    presenting,
    { id: "c", action: "heartbeat", sessionId: "session-b" },
    actor,
    b,
    201,
  );
  expect(kept.active && kept.presenting).toBe(true);
  const cleared = transitionFollow(
    kept,
    {
      id: "d",
      action: "heartbeat",
      sessionId: "session-b",
      presenting: false,
    },
    actor,
    b,
    202,
  );
  expect(cleared.active && cleared.presenting).toBe(false);
  // A group target shows one webbing map of one group: it needs a
  // real page plus the map id (the group id may be empty = whole map).
  const grouped = transitionFollow(
    idleFollow(),
    {
      id: "g",
      action: "start",
      target: {
        mode: "group",
        sheetId: "main",
        pageId: b.slides[0].id,
        mapId: "map-1",
        groupId: "grp-1",
      },
    },
    actor,
    b,
    300,
    "session-g",
  );
  expect(grouped.active && grouped.target).toEqual({
    mode: "group",
    sheetId: "main",
    pageId: b.slides[0].id,
    mapId: "map-1",
    groupId: "grp-1",
  });
  expect(publicFollow(grouped).active).toBe(true);
  expect(() =>
    transitionFollow(
      idleFollow(),
      {
        id: "g2",
        action: "start",
        target: {
          mode: "group",
          sheetId: "main",
          pageId: b.slides[0].id,
          groupId: "",
        },
      },
      actor,
      b,
    ),
  ).toThrow();
  expect(() =>
    transitionFollow(
      running,
      { id: "pin", action: "pin", sessionId: "session-a" },
      { ...actor, host: false },
      b,
    ),
  ).toThrow();
  expect(() =>
    transitionFollow(
      running,
      { id: "b", action: "move", sessionId: "session-a", target },
      { ...actor, connection: "socket-b" },
      b,
    ),
  ).toThrow();
  const ended = transitionFollow(
    running,
    { id: "b", action: "stop", sessionId: "session-a" },
    { ...actor, connection: "socket-b" },
    b,
  );
  const next = transitionFollow(
    ended,
    { id: "c", action: "start", target },
    actor,
    b,
    200,
    "session-b",
  );
  expect(() =>
    transitionFollow(
      next,
      { id: "late", action: "stop", sessionId: "session-a" },
      actor,
      b,
    ),
  ).toThrow();
  expect(() =>
    transitionFollow(
      idleFollow(),
      {
        id: "bad",
        action: "start",
        target: { mode: "page", sheetId: "main", pageId: "missing" },
      },
      actor,
      b,
    ),
  ).toThrow();
  expect(next.revision).toBe(3);
});

it("accepts scoped edits after another client adds fields in a different CRDT reconstruction order", () => {
  const book = sample(),
    server = new Y.Doc();
  server.clientID = 1;
  applyDeckChange(server, { version: 1, title: "", slides: [] }, book);
  const host = new Y.Doc();
  host.clientID = 2;
  Y.applyUpdate(host, Y.encodeStateAsUpdate(server));
  const protectedElements = host
    .getMap<Y.Map<unknown>>("slides")
    .get(book.slides[1].id)!
    .get("elements") as Y.Map<Y.Map<unknown>>;
  protectedElements
    .get(book.slides[1].elements[0].id)!
    .set("textAlign", "center");
  Y.applyUpdate(server, Y.encodeStateAsUpdate(host));
  const guest = new Y.Doc();
  guest.clientID = 3;
  Y.applyUpdate(guest, Y.encodeStateAsUpdate(server));
  const candidate = new Y.Doc();
  Y.applyUpdate(candidate, Y.encodeStateAsUpdate(server));
  const before = readSharedDeck(server),
    cloned = readSharedDeck(candidate);
  expect(before.slides[1]).toEqual(cloned.slides[1]);
  expect(JSON.stringify(before.slides[1])).not.toBe(
    JSON.stringify(cloned.slides[1]),
  );
  const access = {
    ...defaultAccess(),
    mode: "scoped" as const,
    slides: [book.slides[0].id],
  };
  sharedText(guest, book.slides[0].id, book.slides[0].elements[0].id)!.insert(
    0,
    "担当の編集",
  );
  expect(() =>
    applyAuthorizedUpdate(
      server,
      candidate,
      Y.encodeStateAsUpdate(guest, Y.encodeStateVector(server)),
      access,
      false,
    ),
  ).not.toThrow();
  expect(readSharedDeck(candidate).slides[0].elements[0].text).toContain(
    "担当の編集",
  );
  const forbidden = new Y.Doc();
  Y.applyUpdate(forbidden, Y.encodeStateAsUpdate(server));
  sharedText(guest, book.slides[1].id, book.slides[1].elements[0].id)!.insert(
    0,
    "範囲外",
  );
  expect(() =>
    applyAuthorizedUpdate(
      server,
      forbidden,
      Y.encodeStateAsUpdate(guest, Y.encodeStateVector(server)),
      access,
      false,
    ),
  ).toThrow();
  for (const doc of [server, host, guest, candidate, forbidden]) doc.destroy();
});
