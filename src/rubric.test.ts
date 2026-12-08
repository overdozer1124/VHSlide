import { describe, it, expect } from "vitest";
import { blank } from "./model";
import type { Deck, Element } from "./model";
import { extractRubrics, itemRows, rubricText } from "./rubric";

function rubricTable(criterion: string, a: string, b: string, c: string) {
  return {
    id: "table-1",
    type: "table",
    x: 0,
    y: 0,
    w: 800,
    h: 300,
    table: {
      rows: ["r0", "r1"],
      columns: ["c0", "c1", "c2", "c3"],
      cells: {
        "r0:c0": "観点",
        "r0:c1": "A　十分満足できる",
        "r0:c2": "B　おおむね満足できる",
        "r0:c3": "C　努力を要する",
        "r1:c0": criterion,
        "r1:c1": a,
        "r1:c2": b,
        "r1:c3": c,
      },
      header: true,
    },
  } as unknown as Element;
}

function deckWith(slides: Deck["slides"]): Deck {
  return {
    version: 1,
    title: "テスト",
    slides,
  } as Deck;
}

describe("extractRubrics", () => {
  it("reads a rubric table by its 観点 header", () => {
    const slide = {
      ...blank(0, 0),
      elements: [rubricTable("栄養バランス", "Aの姿", "Bの姿", "Cの姿")],
    };
    const { byRow, fallback } = extractRubrics(deckWith([slide]));
    const rubric = byRow.get("main:0");
    expect(rubric?.levels).toEqual([
      "A　十分満足できる",
      "B　おおむね満足できる",
      "C　努力を要する",
    ]);
    expect(rubric?.criteria).toEqual([
      { name: "栄養バランス", levels: ["Aの姿", "Bの姿", "Cの姿"] },
    ]);
    expect(fallback).toEqual(rubric);
  });

  it("ignores tables that are not rubrics", () => {
    const other = rubricTable("栄養バランス", "Aの姿", "Bの姿", "Cの姿");
    (other.table as { cells: Record<string, string> }).cells["r0:c0"] = "項目";
    const slide = { ...blank(0, 0), elements: [other] };
    const { byRow, fallback } = extractRubrics(deckWith([slide]));
    expect(byRow.size).toBe(0);
    expect(fallback).toBeUndefined();
  });

  it("keeps distinct rubrics per row and drops the fallback", () => {
    const first = {
      ...blank(0, 0),
      elements: [rubricTable("観点1", "a", "b", "c")],
    };
    const second = {
      ...blank(0, 1),
      elements: [rubricTable("観点2", "a", "b", "c")],
    };
    const { byRow, fallback } = extractRubrics(deckWith([first, second]));
    expect(byRow.get("main:0")?.criteria[0].name).toBe("観点1");
    expect(byRow.get("main:1")?.criteria[0].name).toBe("観点2");
    expect(fallback).toBeUndefined();
  });

  it("dedupes the same rubric appearing twice in a deck", () => {
    const intro = {
      ...blank(0, 0),
      elements: [rubricTable("観点1", "a", "b", "c")],
    };
    const selfCheck = {
      ...blank(3, 0),
      elements: [rubricTable("観点1", "a", "b", "c")],
    };
    const { fallback } = extractRubrics(deckWith([intro, selfCheck]));
    expect(fallback?.criteria[0].name).toBe("観点1");
  });
});

describe("itemRows", () => {
  it("maps answer fields placed on slides to their row", () => {
    const slide = {
      ...blank(2, 1),
      elements: [
        {
          id: "el-1",
          type: "shape",
          responseField: {
            source: "worksheet",
            deckId: "deck",
            worksheetId: "sheet-9",
            field: { id: "memo" },
          },
        } as unknown as Element,
      ],
    };
    const rows = itemRows(deckWith([slide]), "deck");
    expect(rows.get("worksheet:sheet-9")).toBe("main:1");
  });
});

describe("rubricText", () => {
  it("formats criteria with their level labels", () => {
    const text = rubricText({
      levels: ["A　十分満足できる", "B　おおむね満足できる"],
      criteria: [{ name: "栄養バランス", levels: ["Aの姿", "Bの姿"] }],
    });
    expect(text).toBe(
      "観点：栄養バランス\nA　十分満足できる：Aの姿\nB　おおむね満足できる：Bの姿",
    );
  });
});
