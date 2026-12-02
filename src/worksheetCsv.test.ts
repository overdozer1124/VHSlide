import { describe, expect, it } from "vitest";
import { worksheetValueText } from "./worksheetCsv";
import type { WorksheetField } from "./worksheets";

const field = (patch: Partial<WorksheetField>): WorksheetField => ({
  id: "f",
  label: "項目",
  kind: "single",
  options: ["昼", "夕"],
  placeholder: "",
  section: "",
  wide: false,
  ...patch,
});

describe("worksheetValueText after field edits", () => {
  it("resolves current options by index", () => {
    expect(worksheetValueText(field({}), { f: [1] })).toBe("夕");
  });
  it("shows the placeholder for a removed option (-1)", () => {
    expect(worksheetValueText(field({}), { f: [-1] })).toBe(
      "（削除された選択肢）",
    );
  });
  it("shows the placeholder for an out-of-range index", () => {
    expect(worksheetValueText(field({}), { f: [5] })).toBe(
      "（削除された選択肢）",
    );
  });
  it("keeps order answers readable with a removed step", () => {
    expect(
      worksheetValueText(field({ kind: "order" }), { f: [0, -1] }),
    ).toBe("昼 → （削除された選択肢）");
  });
  it("shows leftover indices after a kind change to text", () => {
    expect(
      worksheetValueText(field({ kind: "text", options: [] }), { f: [-1] }),
    ).toBe("（削除された選択肢）");
  });
  it("shows a stored text answer after a kind change to single", () => {
    expect(worksheetValueText(field({}), { f: "文章の回答" })).toBe(
      "文章の回答",
    );
  });
});
