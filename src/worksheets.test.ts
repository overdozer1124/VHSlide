import { describe, it, expect } from "vitest";
import {
  parseWorksheet,
  parseWorksheetBinding,
  parseWorksheetValues,
  worksheetReasonKey,
  worksheetList,
  WORKSHEET_FIELD_MAX,
} from "./worksheets";
import { DatabaseSync } from "node:sqlite";
import type { HistorySQL } from "./historyStore";
import {
  worksheetTemplate,
  worksheetTemplateNames,
} from "./worksheetTemplates";
import { worksheetCsv } from "./worksheetCsv";
import { sample, parseDeck, serializeDeck } from "./model";
import { modalLayoutItems } from "./WorksheetModalLayout";
import {
  mergeWorksheetSection,
  moveWorksheetFieldToSection,
  moveWorksheetSection,
  sectionWorksheet,
  worksheetFieldGroups,
  worksheetScoreFieldsForLayout,
} from "./worksheetSections";
describe("worksheets", () => {
  it("clears the legacy text default from drawing guidance, keeps custom guidance", () => {
    const sheet = worksheetTemplate("blank");
    sheet.fields[0].kind = "drawing";
    sheet.fields[0].placeholder = "ここに自分の考えを入力";
    expect(parseWorksheet(sheet).fields[0].placeholder).toBe("");
    const custom = parseWorksheet({
      ...sheet,
      fields: [
        { ...sheet.fields[0], placeholder: "調べた画像を貼り付けよう" },
      ],
    });
    expect(custom.fields[0].placeholder).toBe("調べた画像を貼り付けよう");
    const text = parseWorksheet({
      ...sheet,
      fields: [{ ...sheet.fields[0], kind: "text" }],
    });
    expect(text.fields[0].placeholder).toBe("ここに自分の考えを入力");
  });
  it("round-trips free fields and validates free answers as drawing scenes", () => {
    const sheet = worksheetTemplate("blank");
    sheet.fields[0].kind = "free";
    sheet.fields[0].placeholder = "ここに自分の考えを入力";
    const parsed = parseWorksheet(sheet);
    expect(parsed.fields[0].kind).toBe("free");
    // The legacy text default is cleared like for drawing fields.
    expect(parsed.fields[0].placeholder).toBe("");
    expect(parseWorksheet(parsed)).toEqual(parsed);
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], options: ["a", "b"] }],
      }),
    ).toThrow();
    const id = parsed.fields[0].id;
    expect(parseWorksheetValues(parsed, {})[id]).toBe("");
    const sceneValue = JSON.stringify({
      v: 2,
      flat: "data:image/jpeg;base64,/9j/AAAA",
      objects: [
        {
          id: "t",
          src: "",
          text: "まとめ",
          size: 0.1,
          x: 0.1,
          y: 0.1,
          w: 0.4,
          h: 0.2,
        },
      ],
      strokes: "",
    });
    expect(parseWorksheetValues(parsed, { [id]: sceneValue })[id]).toBe(
      sceneValue,
    );
    expect(() =>
      parseWorksheetValues(parsed, { [id]: "ただの文字列" }),
    ).toThrow();
    expect(() => parseWorksheetValues(parsed, { [id]: 42 })).toThrow();
  });
  it("round-trips the hide-label setting and rejects it for checkbox fields", () => {
    const sheet = worksheetTemplate("blank");
    sheet.fields[0].kind = "drawing";
    sheet.fields[0].hideLabel = true;
    const parsed = parseWorksheet(sheet);
    expect(parsed.fields[0].hideLabel).toBe(true);
    expect(parseWorksheet(parsed)).toEqual(parsed);
    const visible = parseWorksheet({
      ...sheet,
      fields: [{ ...sheet.fields[0], hideLabel: false }],
    });
    expect(visible.fields[0].hideLabel).toBeUndefined();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [
          { ...sheet.fields[0], kind: "checkbox", hideLabel: true },
        ],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], hideLabel: "yes" as never }],
      }),
    ).toThrow();
  });
  it("round-trips the label layout settings and rejects them for checkbox fields", () => {
    const sheet = worksheetTemplate("blank");
    sheet.fields[0].labelLayout = "left";
    sheet.fields[0].labelVertical = true;
    sheet.fields[0].labelCompact = true;
    const parsed = parseWorksheet(sheet);
    expect(parsed.fields[0].labelLayout).toBe("left");
    expect(parsed.fields[0].labelVertical).toBe(true);
    expect(parsed.fields[0].labelCompact).toBe(true);
    expect(parseWorksheet(parsed)).toEqual(parsed);
    const plain = parseWorksheet({
      ...sheet,
      fields: [
        {
          ...sheet.fields[0],
          labelLayout: undefined,
          labelVertical: false,
          labelCompact: false,
        },
      ],
    });
    expect(plain.fields[0].labelLayout).toBeUndefined();
    expect(plain.fields[0].labelVertical).toBeUndefined();
    expect(plain.fields[0].labelCompact).toBeUndefined();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [
          { ...sheet.fields[0], kind: "checkbox", labelLayout: "left" },
        ],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], labelLayout: "right" as never }],
      }),
    ).toThrow();
  });
  it("round-trips optionsVertical for choice fields and rejects it elsewhere", () => {
    const sheet = worksheetTemplate("blank");
    const choice = {
      ...sheet.fields[0],
      kind: "single" as const,
      options: ["はい", "いいえ"],
      optionsVertical: true,
    };
    const parsed = parseWorksheet({ ...sheet, fields: [choice] });
    expect(parsed.fields[0].optionsVertical).toBe(true);
    expect(parseWorksheet(parsed)).toEqual(parsed);
    const multi = parseWorksheet({
      ...sheet,
      fields: [{ ...choice, kind: "multiple" as const }],
    });
    expect(multi.fields[0].optionsVertical).toBe(true);
    const off = parseWorksheet({
      ...sheet,
      fields: [{ ...choice, optionsVertical: false }],
    });
    expect(off.fields[0].optionsVertical).toBeUndefined();
    const plain = parseWorksheet({
      ...sheet,
      fields: [{ ...choice, optionsVertical: undefined }],
    });
    expect(plain.fields[0].optionsVertical).toBeUndefined();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...choice, kind: "text" as const, options: [] }],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...choice, kind: "order" as const }],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...choice, optionsVertical: "yes" as never }],
      }),
    ).toThrow();
  });
  it("round-trips ordering fields and validates ordering answers", () => {
    const sheet = worksheetTemplate("blank");
    sheet.fields[0].kind = "order";
    sheet.fields[0].options = ["I", "am", "a", "student"];
    const parsed = parseWorksheet(sheet);
    expect(parsed.fields[0].kind).toBe("order");
    expect(parsed.fields[0].options).toEqual(["I", "am", "a", "student"]);
    expect(parseWorksheet(parsed)).toEqual(parsed);
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], options: ["I"] }],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], reason: true }],
      }),
    ).toThrow();
    const asListed = parseWorksheet({
      ...sheet,
      fields: [{ ...sheet.fields[0], orderAsListed: true }],
    });
    expect(asListed.fields[0].orderAsListed).toBe(true);
    expect(parseWorksheet(asListed)).toEqual(asListed);
    expect(
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], orderAsListed: false }],
      }).fields[0].orderAsListed,
    ).toBeUndefined();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [
          {
            ...sheet.fields[0],
            kind: "text",
            options: [],
            orderAsListed: true,
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], orderAsListed: "yes" as never }],
      }),
    ).toThrow();
    const id = parsed.fields[0].id;
    expect(parseWorksheetValues(parsed, {})[id]).toEqual([]);
    expect(parseWorksheetValues(parsed, { [id]: [2, 0, 3, 1] })[id]).toEqual([
      2, 0, 3, 1,
    ]);
    expect(parseWorksheetValues(parsed, { [id]: [1, 0] })[id]).toEqual([1, 0]);
    expect(() => parseWorksheetValues(parsed, { [id]: [0, 0] })).toThrow();
    expect(() => parseWorksheetValues(parsed, { [id]: [4] })).toThrow();
    expect(() => parseWorksheetValues(parsed, { [id]: "0,1" })).toThrow();
    const csv = worksheetCsv({
      ...parsed,
      id: "sheet",
      created: 0,
      status: "open",
      results: {
        responses: [
          {
            respondentId: "u",
            name: "生徒",
            email: "",
            updated: 0,
            values: { [id]: [0, 1, 2, 3] },
          },
        ],
      },
    });
    expect(csv).toContain("I → am → a → student");
  });
  it("validates image answers as bounded JPEG data and keeps empty answers compatible", () => {
    const sheet = worksheetTemplate("blank");
    sheet.fields[0].kind = "drawing";
    const parsed = parseWorksheet(sheet);
    const id = parsed.fields[0].id;
    expect(parseWorksheetValues(parsed, {})[id]).toBe("");
    const image = "data:image/jpeg;base64,/9j/4AAQ";
    expect(parseWorksheetValues(parsed, { [id]: image })[id]).toBe(image);
    const csv = worksheetCsv({
      ...parsed,
      id: "sheet",
      created: 0,
      status: "open",
      results: {
        responses: [
          {
            respondentId: "u",
            name: "生徒",
            email: "",
            updated: 0,
            values: { [id]: image },
          },
        ],
      },
    });
    expect(csv).toContain("画像・手描きの回答あり");
    expect(csv).not.toContain("data:image");
    for (const invalid of [
      "data:image/svg+xml;base64,PHN2Zz4=",
      "https://example.com/a.jpg",
      "data:image/jpeg;base64,/9j/" + "A".repeat(120000),
    ])
      expect(() => parseWorksheetValues(parsed, { [id]: invalid })).toThrow();
  });
  it("groups checkboxes separately by section identity, including legacy sections", () => {
    const sheet = sectionWorksheet(worksheetTemplate("check"));
    const first = sheet.sections![0];
    const second = { id: "another", title: first.title };
    const fields = sheet.fields
      .slice(0, 4)
      .map((f, i) =>
        i < 2 ? f : { ...f, sectionId: second.id, section: second.title },
      );
    const grouped = { ...sheet, sections: [first, second], fields };
    expect(worksheetFieldGroups(fields).map((g) => g.fields.length)).toEqual([
      2, 2,
    ]);
    expect(
      worksheetScoreFieldsForLayout(grouped, fields[0].id),
    ).toBeUndefined();
    expect(
      worksheetScoreFieldsForLayout(grouped, fields[1].id)?.map((f) => f.id),
    ).toEqual(fields.slice(0, 2).map((f) => f.id));
    expect(worksheetScoreFieldsForLayout(grouped, fields[3].id)?.length).toBe(
      2,
    );
    const legacy = fields.map(({ sectionId: _id, ...f }) => f);
    expect(worksheetFieldGroups(legacy).map((g) => g.fields.length)).toEqual([
      4,
    ]);
  });
  it("reorders and merges sections while preserving field order, IDs and answers", () => {
    const original = sectionWorksheet(worksheetTemplate("reason"));
    const [first, second] = original.sections!;
    const ids = original.fields.map((f) => f.id);
    const moved = moveWorksheetSection(original, second.id, -1);
    expect(moved.sections!.map((s) => s.id)).toEqual([second.id, first.id]);
    expect(moved.fields.map((f) => f.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(parseWorksheet(moved)).toEqual(moved);
    const merged = mergeWorksheetSection(moved, second.id, 1);
    expect(merged.sections).toEqual([first]);
    expect(merged.fields.map((f) => f.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(
      merged.fields.every(
        (f) => f.sectionId === first.id && f.section === first.title,
      ),
    ).toBe(true);
    expect(parseWorksheet(merged)).toEqual(merged);
    expect(parseWorksheetValues(merged, { [ids[2]]: "回答" })[ids[2]]).toBe(
      "回答",
    );
    expect(moveWorksheetSection(original, first.id, -1)).toBe(original);
    expect(mergeWorksheetSection(original, second.id, 1)).toBe(original);
  });
  it("moves fields between sections, including empty sections, without changing their IDs", () => {
    const original = sectionWorksheet(worksheetTemplate("reason"));
    const empty = { id: crypto.randomUUID(), title: "空のセクション" };
    const sheet = {
      ...original,
      sections: [original.sections![0], empty, ...original.sections!.slice(1)],
    };
    const field = sheet.fields[0];
    const moved = moveWorksheetFieldToSection(sheet, field.id, empty.id);
    expect(moved.fields.map((f) => f.id)).toEqual([
      sheet.fields[1].id,
      field.id,
      ...sheet.fields.slice(2).map((f) => f.id),
    ]);
    expect(moved.fields[1]).toEqual({
      ...field,
      sectionId: empty.id,
      section: empty.title,
    });
    expect(sheet.fields[0]).toEqual(field);
    expect(parseWorksheet(moved)).toEqual(moved);
    const value = { [field.id]: "保存済みの回答" };
    expect(parseWorksheetValues(moved, value)[field.id]).toBe("保存済みの回答");
    const last = moveWorksheetFieldToSection(
      moved,
      field.id,
      original.sections![1].id,
    );
    expect(last.fields.at(-1)?.id).toBe(field.id);
    expect(
      moveWorksheetFieldToSection(last, field.id, original.sections![1].id),
    ).toBe(last);
  });
  it("keeps participant order stable and reveals only explicitly published anonymous summaries", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(
      "CREATE TABLE worksheets(id TEXT,deck TEXT,definition TEXT,status TEXT,created INTEGER); CREATE TABLE worksheet_answers(worksheet TEXT,author TEXT,value TEXT,updated INTEGER); CREATE TABLE users(id TEXT,name TEXT,email TEXT); CREATE TABLE members(deck TEXT,user_id TEXT); CREATE TABLE recipients(deck TEXT,user_id TEXT,rank INTEGER)",
    );
    const sql: HistorySQL = (query, ...args) => db.prepare(query).all(...args);
    const field = {
      ...worksheetTemplate("blank").fields[0],
      id: "choice",
      kind: "single",
      options: ["A", "B"],
      reason: true,
    };
    const def = { title: "質問", description: "", fields: [field] };
    db.prepare("INSERT INTO worksheets VALUES(?,?,?,?,?)").run(
      "sheet",
      "deck",
      JSON.stringify(def),
      "open",
      1,
    );
    for (const [id, rank, selected, updated] of [
      ["b", 1, 1, 100],
      ["a", 0, 0, 200],
    ] as const) {
      db.prepare("INSERT INTO users VALUES(?,?,?)").run(id, id, `${id}@test`);
      db.prepare("INSERT INTO members VALUES(?,?)").run("deck", id);
      db.prepare("INSERT INTO recipients VALUES(?,?,?)").run("deck", id, rank);
      db.prepare("INSERT INTO worksheet_answers VALUES(?,?,?,?)").run(
        "sheet",
        id,
        JSON.stringify({ choice: [selected], "choice:reason": "秘密" }),
        updated,
      );
    }
    const host = worksheetList(sql, "deck", "host", true)[0];
    expect(host.results!.responses.map((r) => r.respondentId)).toEqual([
      "a",
      "b",
    ]);
    expect(host.summaries!.choice).toEqual({ count: 2, counts: [1, 1] });
    const privateGuest = worksheetList(sql, "deck", "a", false)[0];
    expect(privateGuest.results).toBeUndefined();
    expect(privateGuest.summaries).toBeUndefined();
    db.prepare("UPDATE worksheets SET definition=?").run(
      JSON.stringify({ ...def, fields: [{ ...field, aggregatePublic: true }] }),
    );
    const guest = worksheetList(sql, "deck", "a", false)[0];
    expect(guest.summaries!.choice).toEqual({ count: 2, counts: [1, 1] });
    expect(JSON.stringify(guest.summaries)).not.toContain("秘密");
    db.prepare(
      "UPDATE worksheet_answers SET updated=999 WHERE author='b'",
    ).run();
    expect(
      worksheetList(sql, "deck", "host", true)[0].results!.responses.map(
        (r) => r.respondentId,
      ),
    ).toEqual(["a", "b"]);
    db.close();
  });
  it("migrates existing groups to independent sections without changing field IDs or answers", () => {
    const legacy = worksheetTemplate("reason");
    const migrated = sectionWorksheet(legacy);
    expect(migrated.sections?.map((s) => s.title)).toEqual([
      "理由と工夫",
      "話し合い",
    ]);
    expect(migrated.fields.map((f) => f.id)).toEqual(
      legacy.fields.map((f) => f.id),
    );
    expect(migrated.fields[0].sectionId).toBe(migrated.fields[1].sectionId);
    expect(migrated.fields[2].sectionId).not.toBe(migrated.fields[1].sectionId);
    const empty = { id: "empty-section", title: "これから入力" };
    const saved = parseWorksheet({
      ...migrated,
      sections: [...migrated.sections!, empty],
    });
    expect(saved.sections?.at(-1)).toEqual(empty);
    const values = { [legacy.fields[0].id]: "残したい回答" };
    expect(parseWorksheetValues(saved, values)[legacy.fields[0].id]).toBe(
      "残したい回答",
    );
    expect(() => parseWorksheet({ ...saved, sections: [] })).toThrow();
  });
  it("keeps choices and reasons separately, validates partial saves, and exports both", () => {
    const base = worksheetTemplate("blank");
    const field = {
      ...base.fields[0],
      kind: "multiple" as const,
      options: ["朝", "昼"],
      reason: true,
    };
    const sheet = parseWorksheet({ ...base, fields: [field] });
    const reasonKey = worksheetReasonKey(field.id);
    const values = parseWorksheetValues(sheet, {
      [field.id]: [1],
      [reasonKey]: "理由,を記入",
    });
    expect(values[field.id]).toEqual([1]);
    expect(values[reasonKey]).toBe("理由,を記入");
    expect(
      parseWorksheetValues(sheet, { [reasonKey]: "途中" })[reasonKey],
    ).toBe("途中");
    expect(() =>
      parseWorksheetValues(sheet, { [reasonKey]: "x".repeat(2001) }),
    ).toThrow();
    expect(() =>
      parseWorksheetValues(
        { ...sheet, fields: [{ ...field, reason: undefined }] },
        { [reasonKey]: "不要" },
      ),
    ).toThrow();
    const csv = worksheetCsv({
      ...sheet,
      id: "sheet",
      status: "open",
      created: 0,
      results: {
        responses: [
          {
            respondentId: "u",
            name: "生徒",
            email: "a@test",
            updated: 0,
            values,
          },
        ],
      },
    });
    expect(csv).toContain(`"${field.label}：理由"`);
    expect(csv).toContain('"昼","理由,を記入"');
  });
  it("preserves and validates modal layout while placing newly added fields below it", () => {
    const sheet = worksheetTemplate("reason");
    const layout = {
      items: [{ id: sheet.fields[0].id, x: 50, y: 20, w: 450, h: 160 }],
    };
    const updated = { ...sheet, modalLayout: layout };
    expect(parseWorksheet(updated).modalLayout).toEqual(layout);
    const items = modalLayoutItems(updated);
    expect(items[0]).toEqual(layout.items[0]);
    expect(items[1].y).toBeGreaterThanOrEqual(180);
    expect(() =>
      parseWorksheet({
        ...sheet,
        modalLayout: { items: [{ ...layout.items[0], x: 700 }] },
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        modalLayout: { items: [{ ...layout.items[0], id: "unknown" }] },
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        modalLayout: { items: [layout.items[0], layout.items[0]] },
      }),
    ).toThrow();
  });
  it("validates radar scores and exports each axis and series in separate CSV columns", () => {
    const sheet = worksheetTemplate("radar");
    const f = sheet.fields[0];
    const scores = [1, 2, 3, 4, 5, null, 5, 4, 3, 2, 1, null];
    expect(parseWorksheetValues(sheet, { [f.id]: scores })[f.id]).toEqual(
      scores,
    );
    expect(() => parseWorksheetValues(sheet, { [f.id]: [9] })).toThrow();
    expect(() =>
      parseWorksheetValues(sheet, { [f.id]: [9, ...scores.slice(1)] }),
    ).toThrow();
    const csv = worksheetCsv({
      ...sheet,
      id: "sheet",
      created: 0,
      status: "open",
      results: {
        responses: [
          {
            respondentId: "u",
            name: "生徒",
            email: "a@test",
            updated: 0,
            values: { [f.id]: scores },
          },
        ],
      },
    });
    expect(csv).toContain('"項目ごとの評価：場面1：項目1"');
    expect(csv).toContain('"項目ごとの評価：場面2：項目6"');
    expect(csv).toContain('"1","2","3","4","5","","5","4","3","2","1",""');
  });
  it("preserves optional layout settings through serialization and rejects invalid dimensions", () => {
    const sheet = worksheetTemplate("blank");
    const styled = {
      ...sheet,
      fontSize: 24,
      fields: [
        {
          ...sheet.fields[0],
          widthPercent: 70,
          inputHeight: 120,
          fontSize: 22,
        },
      ],
    };
    expect(parseWorksheet(styled)).toEqual(styled);
    const book = sample();
    book.slides[0].elements.push({
      id: crypto.randomUUID(),
      type: "shape",
      shape: "rounded",
      fill: "#ffffff",
      stroke: "#dc8945",
      x: 0,
      y: 0,
      w: 900,
      h: 500,
      worksheet: {
        ...styled,
        deckId: crypto.randomUUID(),
        worksheetId: crypto.randomUUID(),
      },
    });
    expect(parseDeck(serializeDeck(book))).toEqual(book);
    expect(() =>
      parseWorksheet({
        ...styled,
        fields: [{ ...styled.fields[0], widthPercent: 101 }],
      }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...styled,
        fields: [{ ...styled.fields[0], inputHeight: -1 }],
      }),
    ).toThrow();
    expect(() => parseWorksheet({ ...styled, fontSize: 999 })).toThrow();
  });
  it("validates every classroom template and preserves only portable definitions", () => {
    for (const kind of Object.keys(
      worksheetTemplateNames,
    ) as (keyof typeof worksheetTemplateNames)[]) {
      const definition = worksheetTemplate(kind);
      expect(parseWorksheet(definition)).toEqual(definition);
      const sheet = parseWorksheetBinding({
        ...definition,
        deckId: crypto.randomUUID(),
        worksheetId: crypto.randomUUID(),
        results: { secret: "private" },
        own: { secret: "private" },
      });
      expect(sheet).not.toHaveProperty("results");
      expect(sheet).not.toHaveProperty("own");
      const book = sample();
      book.slides[0].elements.push({
        id: crypto.randomUUID(),
        type: "shape",
        shape: "rounded",
        fill: "#ffffff",
        stroke: "#dc8945",
        x: 0,
        y: 0,
        w: 900,
        h: 500,
        worksheet: sheet,
      });
      expect(parseDeck(serializeDeck(book))).toEqual(book);
    }
  });
  it("accepts partial work and unchecked checklists, rejects invalid types and foreign fields", () => {
    const sheet = worksheetTemplate("check");
    const values = parseWorksheetValues(sheet, {});
    expect(Object.values(values).every((v) => v === false)).toBe(true);
    expect(() =>
      parseWorksheetValues(sheet, { [sheet.fields[0].id]: "yes" }),
    ).toThrow();
    expect(() => parseWorksheetValues(sheet, { foreign: "bad" })).toThrow();
    const text = worksheetTemplate("reason");
    expect(parseWorksheetValues(text, {})[text.fields[0].id]).toBe("");
    expect(() =>
      parseWorksheetValues(text, { [text.fields[0].id]: "あ".repeat(2001) }),
    ).toThrow();
  });
  it("rejects duplicate ids, unsafe keys, too many fields, invalid choices and mixed bindings", () => {
    const sheet = worksheetTemplate("blank");
    expect(() =>
      parseWorksheet({ ...sheet, fields: [sheet.fields[0], sheet.fields[0]] }),
    ).toThrow();
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: [{ ...sheet.fields[0], id: "__proto__" }],
      }),
    ).toThrow();
    expect(
      parseWorksheet({
        ...sheet,
        fields: Array.from({ length: WORKSHEET_FIELD_MAX }, (_, i) => ({
          ...sheet.fields[0],
          id: String(i),
        })),
      }).fields,
    ).toHaveLength(WORKSHEET_FIELD_MAX);
    expect(() =>
      parseWorksheet({
        ...sheet,
        fields: Array.from({ length: WORKSHEET_FIELD_MAX + 1 }, (_, i) => ({
          ...sheet.fields[0],
          id: String(i),
        })),
      }),
    ).toThrow();
    const choice = {
      ...sheet,
      fields: [
        { ...sheet.fields[0], kind: "single" as const, options: ["A", "B"] },
      ],
    };
    expect(() =>
      parseWorksheetValues(choice, { [choice.fields[0].id]: [0, 1] }),
    ).toThrow();
    expect(() =>
      parseWorksheetValues(choice, { [choice.fields[0].id]: [2] }),
    ).toThrow();
    const book = sample();
    book.slides[0].elements.push({
      id: crypto.randomUUID(),
      type: "text",
      x: 0,
      y: 0,
      w: 900,
      h: 500,
      worksheet: parseWorksheetBinding({
        ...sheet,
        deckId: crypto.randomUUID(),
        worksheetId: crypto.randomUUID(),
      }),
    });
    expect(() => parseDeck(serializeDeck(book))).toThrow();
  });
  it("exports one row per account with all fields, BOM, multiline quoting and formula protection", () => {
    const sheet = worksheetTemplate("blank");
    const id = sheet.fields[0].id;
    const csv = worksheetCsv({
      ...sheet,
      id: "s",
      created: 0,
      status: "open",
      results: {
        responses: [
          {
            respondentId: "u",
            name: "=1+1",
            email: "a@test",
            updated: 0,
            values: { [id]: '日本語,"花"\n次' },
          },
        ],
      },
    });
    expect(csv.startsWith("\ufeff")).toBe(true);
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"日本語,""花""\n次"');
    expect(() =>
      worksheetCsv({ ...sheet, id: "s", created: 0, status: "open" }),
    ).toThrow("ホスト");
  });
});
