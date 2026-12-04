import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  EMBED_STATE_MAX_BYTES,
  EMBED_STATE_PER_AUTHOR,
  embedStateBytes,
  embedStateCommand,
  embedStateSchema,
  isEmbedElementId,
} from "./embedStates.ts";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(
    "CREATE TABLE decks(id TEXT PRIMARY KEY); CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT);",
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
