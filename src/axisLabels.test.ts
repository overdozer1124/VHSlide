import { describe, expect, it } from "vitest";
import { defaultAxisLabel } from "./axes";
import { parseDeck, sample, serializeDeck } from "./model";
import { pageOrigin } from "./pageScope";
import { studentText } from "./studentText";

// Rows are topics, columns go into detail (1.5.0).
describe("default row and column headings", () => {
  it("names every row as a topic", () => {
    expect([0, 1, 9].map((y) => defaultAxisLabel("rows", y))).toEqual([
      "話題 1",
      "話題 2",
      "話題 10",
    ]);
  });
  it("names only the first column; later columns show just their number", () => {
    expect([0, 1, 9].map((x) => defaultAxisLabel("columns", x))).toEqual([
      "はじまり",
      "",
      "",
    ]);
  });
  it("matches the follow screen's row wording, with an easy version", () => {
    expect(studentText("normal", "follow.topic", { n: 3 })).toBe(
      defaultAxisLabel("rows", 2),
    );
    expect(studentText("easy", "follow.topic", { n: 3 })).toBe("わだい 3");
  });
  it("stays out of saved data and of the page scope, which shows given names only", () => {
    const deck = sample();
    const page = deck.slides.find((s) => s.x === 0 && s.y === 0)!;
    expect(pageOrigin(deck, page)).toBe("1行 / 1列");
    const saved = serializeDeck(parseDeck(serializeDeck(deck)));
    expect(saved).not.toContain("rowLabels");
    expect(saved).not.toContain("columnLabels");
  });
});
