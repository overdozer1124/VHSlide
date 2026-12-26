import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { editSlideSchema } from "./editSlides";
import { blank } from "./model";
import {
  ensureEditGallery,
  galleryBuild,
  galleryCommand,
} from "./responseGallery";
import { worksheetTemplate } from "./worksheetTemplates";
import type { HistorySQL } from "./historyStore";

it("reads and removes a gallery saved in the original single-slide format", () => {
  const slide = blank(0, 0);
  const snapshot = { slide, cards: [], names: false, live: false, created: 1 };
  let row: Record<string, string> | undefined = {
    slide: JSON.stringify(slide),
    config: JSON.stringify({ participants: null, names: false, live: false }),
    snapshot: JSON.stringify(snapshot),
  };
  const sql: HistorySQL = (query) => {
    if (query.startsWith("SELECT * FROM response_gallery"))
      return row ? [row] : [];
    if (query.startsWith("DELETE FROM response_gallery")) row = undefined;
    return [];
  };
  const read = galleryCommand(sql, "deck", "guest", false, "read", {});
  expect(read.gallery).toEqual(snapshot);
  expect(read.galleries).toEqual([snapshot]);
  expect(
    galleryCommand(sql, "deck", "host", true, "stop", { slideId: slide.id })
      .galleries,
  ).toEqual([]);
  expect(
    galleryCommand(sql, "deck", "guest", false, "read", {}).gallery,
  ).toBeNull();
});

describe("gallery card order", () => {
  it("follows the account order (recipient rank), not respondent ids or answer time", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(
      "CREATE TABLE worksheets(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE worksheet_answers(worksheet TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE surveys(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE survey_answers(survey TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE survey_chart_publications(survey TEXT); CREATE TABLE users(id TEXT,name TEXT,email TEXT); CREATE TABLE members(deck TEXT,user_id TEXT); CREATE TABLE recipients(deck TEXT,user_id TEXT,rank INTEGER)",
    );
    const sql: HistorySQL = (query, ...args) =>
      db.prepare(query).all(...args) as Record<string, unknown>[];
    const field = { ...worksheetTemplate("blank").fields[0], id: "memo" };
    db.prepare("INSERT INTO worksheets VALUES(?,?,?,?,?)").run(
      "sheet",
      "deck",
      JSON.stringify({ title: "質問", description: "", fields: [field] }),
      "open",
      1,
    );
    // Account order is b (rank 0), c (rank 1), a (rank 2); the ids and
    // the answer times both run in the opposite direction on purpose.
    // d has no recipient row and falls back to member registration order.
    const people: [string, string, number | null, number][] = [
      ["a-user", "生徒A", 2, 100],
      ["b-user", "生徒B", 0, 300],
      ["c-user", "生徒C", 1, 200],
      ["d-user", "生徒D", null, 400],
    ];
    for (const [id, name, rank, updated] of people) {
      db.prepare("INSERT INTO users VALUES(?,?,?)").run(id, name, `${id}@test`);
      db.prepare("INSERT INTO members VALUES(?,?)").run("deck", id);
      if (rank !== null)
        db.prepare("INSERT INTO recipients VALUES(?,?,?)").run("deck", id, rank);
      db.prepare("INSERT INTO worksheet_answers VALUES(?,?,?,?)").run(
        "sheet",
        id,
        JSON.stringify({ memo: `${name}の回答` }),
        updated,
      );
    }
    const slide = {
      ...blank(0, 0),
      id: "s1",
      elements: [
        {
          id: "el",
          type: "shape" as const,
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          fill: "#ffffff",
          stroke: "#000000",
          worksheet: {
            deckId: "deck",
            worksheetId: "sheet",
            title: "質問",
            description: "",
            fields: [field],
          },
        },
      ],
    };
    const gallery = galleryBuild(
      sql,
      "deck",
      "host",
      slide,
      { participants: null, names: true, live: false },
      true,
    );
    expect(gallery.cards.map((c) => c.name)).toEqual([
      "生徒B",
      "生徒C",
      "生徒A",
      "生徒D",
    ]);
  });
});

describe("gallery unanswered members (console improvement)", () => {
  function fixture() {
    const db = new DatabaseSync(":memory:");
    db.exec(
      "CREATE TABLE worksheets(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE worksheet_answers(worksheet TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE surveys(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE survey_answers(survey TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE survey_chart_publications(survey TEXT); CREATE TABLE users(id TEXT,name TEXT,email TEXT); CREATE TABLE members(deck TEXT,user_id TEXT); CREATE TABLE recipients(deck TEXT,user_id TEXT,rank INTEGER)",
    );
    const sql: HistorySQL = (query, ...args) =>
      db.prepare(query).all(...args) as Record<string, unknown>[];
    const field = { ...worksheetTemplate("blank").fields[0], id: "memo" };
    db.prepare("INSERT INTO worksheets VALUES(?,?,?,?,?)").run(
      "sheet",
      "deck",
      JSON.stringify({ title: "質問", description: "", fields: [field] }),
      "open",
      1,
    );
    const people: [string, string, number][] = [
      ["host", "先生", 9],
      ["a-user", "生徒A", 2],
      ["b-user", "生徒B", 0],
      ["c-user", "生徒C", 1],
    ];
    for (const [id, name, rank] of people) {
      db.prepare("INSERT INTO users VALUES(?,?,?)").run(id, name, `${id}@test`);
      db.prepare("INSERT INTO members VALUES(?,?)").run("deck", id);
      db.prepare("INSERT INTO recipients VALUES(?,?,?)").run("deck", id, rank);
    }
    db.prepare("INSERT INTO worksheet_answers VALUES(?,?,?,?)").run(
      "sheet",
      "a-user",
      JSON.stringify({ memo: "Aの回答" }),
      100,
    );
    const slide = {
      ...blank(0, 0),
      id: "s1",
      elements: [
        {
          id: "el",
          type: "shape" as const,
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          fill: "#ffffff",
          stroke: "#000000",
          worksheet: {
            deckId: "deck",
            worksheetId: "sheet",
            title: "質問",
            description: "",
            fields: [field],
          },
        },
      ],
    };
    return { sql, slide };
  }
  it("lists members without answers in account order, without the host", () => {
    const { sql, slide } = fixture();
    const gallery = galleryBuild(
      sql,
      "deck",
      "host",
      slide,
      { participants: null, names: true, live: false },
      true,
    );
    expect(gallery.cards.map((c) => c.name)).toEqual(["生徒A"]);
    expect(gallery.unanswered).toEqual([{ name: "生徒B" }, { name: "生徒C" }]);
  });
  it("never includes the unanswered list in a published gallery", () => {
    const { sql, slide } = fixture();
    const gallery = galleryBuild(sql, "deck", "host", slide, {
      participants: null,
      names: true,
      live: false,
    });
    expect(gallery.unanswered).toBeUndefined();
  });
});

describe("switching names while a gallery is shared", () => {
  const DECK = "11111111-1111-4111-8111-111111111111";
  const SHEET = "22222222-2222-4222-8222-222222222222";
  function shared(live: boolean) {
    const db = new DatabaseSync(":memory:");
    db.exec(
      "CREATE TABLE decks(id TEXT PRIMARY KEY); CREATE TABLE worksheets(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE worksheet_answers(worksheet TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE surveys(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE survey_answers(survey TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE survey_chart_publications(survey TEXT); CREATE TABLE users(id TEXT,name TEXT,email TEXT); CREATE TABLE members(deck TEXT,user_id TEXT); CREATE TABLE recipients(deck TEXT,user_id TEXT,rank INTEGER)",
    );
    const sql: HistorySQL = (query, ...args) =>
      db.prepare(query).all(...args) as Record<string, unknown>[];
    db.exec(editSlideSchema);
    db.prepare("INSERT INTO decks VALUES(?)").run(DECK);
    const field = { ...worksheetTemplate("blank").fields[0], id: "memo" };
    db.prepare("INSERT INTO worksheets VALUES(?,?,?,?,?)").run(
      SHEET,
      DECK,
      JSON.stringify({ title: "質問", description: "", fields: [field] }),
      "open",
      1,
    );
    const answer = (id: string, name: string, rank: number) => {
      db.prepare("INSERT INTO users VALUES(?,?,?)").run(id, name, `${id}@test`);
      db.prepare("INSERT INTO members VALUES(?,?)").run(DECK, id);
      db.prepare("INSERT INTO recipients VALUES(?,?,?)").run(DECK, id, rank);
      db.prepare("INSERT INTO worksheet_answers VALUES(?,?,?,?)").run(
        SHEET,
        id,
        JSON.stringify({ memo: `${id}の回答` }),
        100,
      );
    };
    answer("a-user", "生徒A", 2);
    answer("b-user", "生徒B", 1);
    const slide = {
      ...blank(0, 0),
      id: "s1",
      elements: [
        {
          id: "el",
          type: "shape" as const,
          shape: "rect" as const,
          text: "",
          fontSize: 20,
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          fill: "#ffffff",
          stroke: "#000000",
          worksheet: {
            deckId: DECK,
            worksheetId: SHEET,
            title: "質問",
            description: "",
            fields: [field],
          },
        },
      ],
    };
    const host = (action: string, value: Record<string, unknown>) =>
      galleryCommand(sql, DECK, "host", true, action, value);
    const read = () =>
      galleryCommand(sql, DECK, "a-user", false, "read", {}).galleries![0];
    host("publish", { slide, participants: null, names: false, live });
    return { db, sql, slide, answer, host, read };
  }
  const names = (g: { cards: { name: string }[] }) => g.cards.map((c) => c.name);
  const ownNames = (g: ReturnType<ReturnType<typeof shared>["read"]>) =>
    g.cards.map((c) => c.worksheets[0].own?.name);

  for (const live of [false, true])
    it(`shows real names and goes back to the same aliases (live: ${live})`, () => {
      const { host, read } = shared(live);
      const before = read();
      expect(names(before)).toEqual(["回答 1", "回答 2"]);

      const on = host("update", { slideId: "s1", names: true });
      expect(on.gallery).toEqual(on.galleries![0]);
      for (const g of [on.galleries![0], read()]) {
        expect(g.names).toBe(true);
        expect(names(g)).toEqual(["生徒B", "生徒A"]);
        expect(ownNames(g)).toEqual(["生徒B", "生徒A"]);
        expect(g.cards.map((c) => c.id)).toEqual(before.cards.map((c) => c.id));
      }

      const off = host("update", { slideId: "s1", names: false });
      for (const g of [off.galleries![0], read()]) {
        expect(g.names).toBe(false);
        expect(g.cards).toEqual(before.cards);
        expect(JSON.stringify(g)).not.toContain("生徒");
      }
    });

  it("does not publish answers saved after a non-live share", () => {
    const { db, host, read, answer } = shared(false);
    answer("c-user", "生徒C", 0);
    db.prepare("UPDATE worksheet_answers SET value=? WHERE author=?").run(
      JSON.stringify({ memo: "書き直し" }),
      "a-user",
    );
    host("update", { slideId: "s1", names: true });
    expect(names(read())).toEqual(["生徒B", "生徒A"]);
    expect(JSON.stringify(read())).not.toContain("書き直し");
  });

  it("keeps an edit-only gallery empty", () => {
    const { host, read, slide, sql } = shared(false);
    host("stop", {});
    ensureEditGallery(sql, DECK, slide);
    host("update", { slideId: "s1", names: true });
    expect(read().cards).toEqual([]);
  });

  it("rejects non-hosts, unknown slides and invalid values", () => {
    const { sql, host, read } = shared(false);
    const status = (run: () => unknown) => {
      try {
        run();
      } catch (e) {
        return (e as { status: number }).status;
      }
    };
    expect(
      status(() =>
        galleryCommand(sql, DECK, "a-user", false, "update", {
          slideId: "s1",
          names: true,
        }),
      ),
    ).toBe(403);
    expect(status(() => host("update", { slideId: "x", names: true }))).toBe(404);
    expect(status(() => host("update", { names: true }))).toBe(404);
    expect(status(() => host("update", { slideId: "s1", names: "yes" }))).toBe(
      400,
    );
    expect(status(() => host("update", { slideId: "s1" }))).toBe(400);
    expect(read().names).toBe(false);
  });
});
