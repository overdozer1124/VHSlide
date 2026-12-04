import { describe, expect, it } from "vitest";
import {
  embedDeclNeedsSetup,
  fieldForEmbedOutput,
} from "./embedFieldCreate.ts";
import { parseWorksheet } from "./worksheets.ts";
import type { WorksheetDefinition } from "./worksheets.ts";

const sheet = { sections: undefined };
const sectioned = {
  sections: [
    { id: "s1", title: "最初" },
    { id: "s2", title: "最後" },
  ],
};

describe("fieldForEmbedOutput", () => {
  it("maps each output type to its field kind", () => {
    expect(fieldForEmbedOutput({ key: "a", label: "文章", type: "text" }, sheet).kind).toBe("text");
    expect(fieldForEmbedOutput({ key: "b", label: "画像", type: "image" }, sheet).kind).toBe("free");
    expect(fieldForEmbedOutput({ key: "c", label: "1つ", type: "choice" }, sheet).kind).toBe("single");
    expect(fieldForEmbedOutput({ key: "d", label: "複数", type: "choices" }, sheet).kind).toBe("multiple");
    expect(fieldForEmbedOutput({ key: "e", label: "確認", type: "check" }, sheet).kind).toBe("checkbox");
    expect(fieldForEmbedOutput({ key: "f", label: "順番", type: "order" }, sheet).kind).toBe("order");
    expect(fieldForEmbedOutput({ key: "g", label: "数値", type: "numbers" }, sheet).kind).toBe("radar");
  });

  it("uses the declared options and radar shape when the app provides them", () => {
    const choice = fieldForEmbedOutput(
      { key: "s", label: "季節", type: "choice", options: ["春", "夏", "秋", "冬"] },
      sheet,
    );
    expect(choice.options).toEqual(["春", "夏", "秋", "冬"]);
    const radar = fieldForEmbedOutput(
      {
        key: "r",
        label: "自己評価",
        type: "numbers",
        axes: ["集中", "協力", "工夫"],
        series: ["自分"],
        min: 1,
        max: 5,
      },
      sheet,
    );
    expect(radar.radar).toEqual({
      axes: ["集中", "協力", "工夫"],
      series: ["自分"],
      min: 1,
      max: 5,
    });
  });

  it("falls back to placeholder options and radar shape without a declaration", () => {
    const choice = fieldForEmbedOutput(
      { key: "s", label: "季節", type: "choice" },
      sheet,
    );
    expect(choice.options).toEqual(["選択肢1", "選択肢2"]);
    const radar = fieldForEmbedOutput(
      { key: "r", label: "評価", type: "numbers" },
      sheet,
    );
    expect(radar.radar).toEqual({
      axes: ["項目1", "項目2", "項目3"],
      series: ["値"],
      min: 0,
      max: 5,
    });
    expect(embedDeclNeedsSetup({ key: "s", label: "季節", type: "choice" })).toBe(true);
    expect(
      embedDeclNeedsSetup({
        key: "s",
        label: "季節",
        type: "choice",
        options: ["春", "夏"],
      }),
    ).toBe(false);
    expect(embedDeclNeedsSetup({ key: "t", label: "文章", type: "text" })).toBe(false);
  });

  it("appends to the last section of a sectioned worksheet", () => {
    const field = fieldForEmbedOutput(
      { key: "a", label: "文章", type: "text" },
      sectioned,
    );
    expect(field.section).toBe("最後");
    expect(field.sectionId).toBe("s2");
  });

  it("every produced field passes worksheet validation", () => {
    const types = [
      { key: "a", label: "文章", type: "text" },
      { key: "b", label: "画像", type: "image" },
      { key: "c", label: "1つ", type: "choice" },
      { key: "d", label: "複数", type: "choices" },
      { key: "e", label: "確認", type: "check" },
      { key: "f", label: "順番", type: "order" },
      { key: "g", label: "数値", type: "numbers" },
    ] as const;
    for (const decl of types) {
      const definition: WorksheetDefinition = {
        title: "確認",
        description: "",
        fields: [fieldForEmbedOutput(decl, sheet)],
      };
      expect(() => parseWorksheet(definition)).not.toThrow();
    }
  });
});
