import { describe, expect, it } from "vitest";
import {
  fieldCategory,
  hashText,
  listQuestions,
  outOfRangeRespondents,
  shuffledByHash,
} from "./questionDesk";
import type { SurveyView } from "./surveys";
import type { WorksheetField, WorksheetView } from "./worksheets";

const field = (partial: Partial<WorksheetField>): WorksheetField => ({
  id: "f1",
  label: "質問",
  kind: "text",
  options: [],
  placeholder: "",
  section: "",
  wide: true,
  ...partial,
});

const sheet = (fields: WorksheetField[]): WorksheetView => ({
  id: "sheet1",
  title: "シート",
  description: "",
  fields,
  status: "open",
  created: 1,
});

const survey = (partial: Partial<SurveyView>): SurveyView =>
  ({
    id: "s1",
    question: "アンケート",
    kind: "single",
    options: ["はい", "いいえ"],
    status: "open",
    created: 1,
    expected: "",
    ...partial,
  }) as SurveyView;

describe("questionDesk", () => {
  it("maps field kinds to viewer categories", () => {
    expect(fieldCategory(field({ kind: "single" }))).toBe("single");
    expect(fieldCategory(field({ kind: "multiple" }))).toBe("multiple");
    expect(fieldCategory(field({ kind: "text" }))).toBe("text");
    expect(fieldCategory(field({ kind: "drawing" }))).toBe("drawing");
    expect(fieldCategory(field({ kind: "free" }))).toBe("drawing");
    expect(fieldCategory(field({ kind: "checkbox" }))).toBe("other");
    expect(fieldCategory(field({ kind: "order" }))).toBe("other");
    expect(fieldCategory(field({ kind: "radar" }))).toBe("other");
  });

  it("lists surveys and fields behind one doorway", () => {
    const questions = listQuestions(
      [sheet([field({ id: "f9", label: "感想", kind: "text" })])],
      [survey({})],
    );
    expect(questions.map((q) => q.key)).toEqual([
      "survey:s1",
      "field:sheet1:f9",
    ]);
    expect(questions[1]).toMatchObject({
      source: "field",
      sheetTitle: "シート",
      category: "text",
    });
    expect(questions[0]).toMatchObject({ source: "survey", category: "single" });
  });

  it("shuffles deterministically without following input order", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g", "h"].map((key) => ({
      key,
    }));
    const first = shuffledByHash(items, "seed", (i) => i.key);
    const second = shuffledByHash(items, "seed", (i) => i.key);
    expect(first).toEqual(second);
    expect(first.map((i) => i.key).sort()).toEqual(
      items.map((i) => i.key).sort(),
    );
    expect(first.map((i) => i.key)).not.toEqual(items.map((i) => i.key));
    const otherSeed = shuffledByHash(items, "another", (i) => i.key);
    expect(otherSeed.map((i) => i.key)).not.toEqual(first.map((i) => i.key));
  });

  it("hashes text stably", () => {
    expect(hashText("abc")).toBe(hashText("abc"));
    expect(hashText("abc")).not.toBe(hashText("abd"));
  });

  it("counts respondents whose selection fell out of range", () => {
    expect(
      outOfRangeRespondents(["x", "y"], [[0], [2], undefined, [1, 5], []]),
    ).toBe(2);
    expect(outOfRangeRespondents(["x"], [[0], [0]])).toBe(0);
  });
});
