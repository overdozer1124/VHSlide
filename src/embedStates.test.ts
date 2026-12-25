import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  EMBED_STATE_MAX_BYTES,
  EMBED_STATE_PER_AUTHOR,
  embedShareCommand,
  embedShareKey,
  embedStateBytes,
  embedStateCommand,
  embedStateSchema,
  isEmbedElementId,
} from "./embedStates.ts";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(
    "CREATE TABLE decks(id TEXT PRIMARY KEY); CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT); CREATE TABLE members(deck TEXT, user_id TEXT); CREATE TABLE recipients(deck TEXT, user_id TEXT, rank INTEGER);",
  );
  db.exec(embedStateSchema);
  db.exec(embedStateSchema); // 何度実行しても既存の表を壊さない
  db.prepare("INSERT INTO decks VALUES('d1'),('d2')").run();
  db.prepare("INSERT INTO users VALUES('s1','生徒1'),('s2','生徒2')").run();
  const sql = (query: string, ...args: (string | number)[]) =>
    db.prepare(query).all(...(args as never[])) as Record<string, any>[];
  return { db, sql };
}
const save = (
  sql: ReturnType<typeof fixture>["sql"],
  actor: string,
  element: string,
  state: unknown,
  host = false,
  deck = "d1",
) =>
  embedStateCommand(sql, deck, actor, host, "POST", element, {
    value: { state },
  });
const read = (
  sql: ReturnType<typeof fixture>["sql"],
  actor: string,
  element: string,
  host = false,
  respondent?: string,
) => embedStateCommand(sql, "d1", actor, host, "GET", element, { respondent });
const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as { status?: number }).status;
  }
  return 200;
};

describe("embed states (docs/embed-apps.md §9)", () => {
  it("stores one string per respondent, deck and element, readable by the respondent", () => {
    const { sql } = fixture();
    expect(read(sql, "s1", "e1")).toEqual({ state: null });
    save(sql, "s1", "e1", '{"a":1}');
    save(sql, "s1", "e1", '{"a":2}');
    expect(read(sql, "s1", "e1")).toMatchObject({ state: '{"a":2}' });
    expect(read(sql, "s2", "e1")).toEqual({ state: null });
    // 同じ要素IDでも別の作品とは混ざらない
    save(sql, "s1", "e1", "other", false, "d2");
    expect(read(sql, "s1", "e1")).toMatchObject({ state: '{"a":2}' });
    // 空文字で消える
    save(sql, "s1", "e1", "");
    expect(read(sql, "s1", "e1")).toEqual({ state: null });
  });

  it("lists states in the class account order", () => {
    const { db, sql } = fixture();
    save(sql, "s1", "e1", "one");
    save(sql, "s2", "e1", "two");
    // Accounts were loaded s2 first, then s1: the host list follows
    // that order, not the author id order.
    db.prepare("INSERT INTO recipients VALUES('d1','s2',1)").run();
    db.prepare("INSERT INTO recipients VALUES('d1','s1',2)").run();
    const list = embedStateCommand(
      sql,
      "d1",
      "teacher",
      true,
      "GET",
      undefined,
      {},
    );
    expect(
      (list.states as { respondentId: string }[]).map((s) => s.respondentId),
    ).toEqual(["s2", "s1"]);
  });

  it("lets only the host read someone else's state; students cannot", () => {
    const { sql } = fixture();
    save(sql, "s1", "e1", "mine");
    expect(status(() => read(sql, "s2", "e1", false, "s1"))).toBe(403);
    expect(read(sql, "teacher", "e1", true, "s1")).toMatchObject({
      state: "mine",
    });
    const list = embedStateCommand(
      sql,
      "d1",
      "teacher",
      true,
      "GET",
      undefined,
      {},
    );
    expect(list.states).toEqual([
      expect.objectContaining({
        element: "e1",
        respondentId: "s1",
        name: "生徒1",
        size: 4,
      }),
    ]);
    // 生徒の一覧は本人の分だけ（名前も付けない）
    expect(
      embedStateCommand(sql, "d1", "s2", false, "GET", undefined, {}).states,
    ).toEqual([]);
  });

  it("refuses host writes, oversize states, bad element ids and too many elements", () => {
    const { sql } = fixture();
    expect(status(() => save(sql, "teacher", "e1", "x", true))).toBe(403);
    expect(status(() => save(sql, "s1", "e1", 42))).toBe(400);
    expect(status(() => save(sql, "s1", "e/1", "x"))).toBe(404);
    expect(isEmbedElementId("a".repeat(65))).toBe(false);
    // 64KB は UTF-8 のバイト数で数える（日本語は1字3バイト）
    const japanese = "あ".repeat(Math.floor(EMBED_STATE_MAX_BYTES / 3) + 1);
    expect(embedStateBytes(japanese)).toBeGreaterThan(EMBED_STATE_MAX_BYTES);
    expect(status(() => save(sql, "s1", "e1", japanese))).toBe(413);
    expect(
      status(() => save(sql, "s1", "e1", "x".repeat(EMBED_STATE_MAX_BYTES))),
    ).toBe(200);
    for (let i = 2; i <= EMBED_STATE_PER_AUTHOR; i++)
      save(sql, "s1", `e${i}`, "x");
    expect(status(() => save(sql, "s1", "extra", "x"))).toBe(413);
    // 既にある要素の上書きは上限に数えない
    expect(status(() => save(sql, "s1", "e2", "y"))).toBe(200);
  });

  it("is removed together with the deck", () => {
    const { db, sql } = fixture();
    save(sql, "s1", "e1", "x");
    save(sql, "s1", "e1", "y", false, "d2");
    db.prepare("DELETE FROM decks WHERE id='d1'").run();
    expect(sql("SELECT deck FROM embed_states")).toEqual([{ deck: "d2" }]);
  });
});

describe("embed state sharing with students (0.188.0)", () => {
  const share = (
    sql: ReturnType<typeof fixture>["sql"],
    host: boolean,
    element: string,
    value: unknown,
  ) => embedShareCommand(sql, "d1", host, "POST", element, { value });
  const listFor = (
    sql: ReturnType<typeof fixture>["sql"],
    actor: string,
  ) =>
    embedStateCommand(sql, "d1", actor, false, "GET", undefined, {})
      .states as { element: string; respondentId: string; name?: string }[];

  it("only the host can change the share settings", () => {
    const { sql } = fixture();
    expect(status(() => share(sql, false, "e1", { shared: true }))).toBe(403);
    expect(share(sql, true, "e1", { shared: true })).toEqual({
      element: "e1",
      shared: true,
      names: true,
    });
    expect(
      embedShareCommand(sql, "d1", false, "GET", undefined, {}),
    ).toEqual({ shares: [{ element: "e1", names: true }] });
    expect(status(() => share(sql, true, "e/1", { shared: true }))).toBe(404);
    expect(status(() => share(sql, true, "e1", {}))).toBe(400);
  });

  it("participants can read shared states with names; stopping the share closes access at once", () => {
    const { sql } = fixture();
    save(sql, "s1", "e1", "mine");
    save(sql, "s2", "e1", "yours");
    // 共有前は他人の分は一覧にも出ず、読めない
    expect(listFor(sql, "s2").map((r) => r.respondentId)).toEqual(["s2"]);
    expect(status(() => read(sql, "s2", "e1", false, "s1"))).toBe(403);
    share(sql, true, "e1", { shared: true, names: true });
    const rows = listFor(sql, "s2");
    expect(rows).toContainEqual(
      expect.objectContaining({ respondentId: "s1", name: "生徒1" }),
    );
    expect(read(sql, "s2", "e1", false, "s1")).toMatchObject({
      state: "mine",
    });
    // 共有していない別の要素は開かない
    save(sql, "s1", "e2", "secret");
    expect(status(() => read(sql, "s2", "e2", false, "s1"))).toBe(403);
    // 停止すると即座に読めなくなる
    share(sql, true, "e1", { shared: false });
    expect(status(() => read(sql, "s2", "e1", false, "s1"))).toBe(403);
    expect(listFor(sql, "s2").map((r) => r.respondentId)).toEqual(["s2"]);
  });

  it("with names hidden, lists and reads use an opaque key and never the real id or name", () => {
    const { sql } = fixture();
    save(sql, "s1", "e1", "mine");
    share(sql, true, "e1", { shared: true, names: false });
    const key = embedShareKey("d1", "e1", "s1");
    expect(key).not.toContain("s1");
    const rows = listFor(sql, "s2").filter((r) => r.element === "e1");
    expect(rows).toEqual([
      expect.objectContaining({ respondentId: key }),
    ]);
    expect(rows[0]).not.toHaveProperty("name");
    // キーでは読めるが、本人のIDを直接指定しては読めない
    expect(read(sql, "s2", "e1", false, key)).toMatchObject({
      state: "mine",
    });
    expect(status(() => read(sql, "s2", "e1", false, "s1"))).toBe(403);
    // 名前を出す設定へ切り替えると、IDと名前で読める
    share(sql, true, "e1", { shared: true, names: true });
    expect(read(sql, "s2", "e1", false, "s1")).toMatchObject({
      state: "mine",
    });
  });

  it("share settings are removed together with the deck", () => {
    const { db, sql } = fixture();
    share(sql, true, "e1", { shared: true });
    db.prepare("DELETE FROM decks WHERE id='d1'").run();
    expect(sql("SELECT deck FROM embed_shares")).toEqual([]);
  });
});
