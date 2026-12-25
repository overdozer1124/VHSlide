import { describe, expect, it } from "vitest";
import {
  EMBED_IMAGE_INPUT_MAX,
  EmbedRateWindow,
  convertEmbedValue,
  embedRole,
  embedTypeFitsField,
  embedValueForApp,
  isEmbedStateSave,
  parseEmbedHello,
  parseEmbedOutput,
} from "./embedProtocol";
import type { WorksheetDefinition, WorksheetField } from "./worksheets";

const field = (patch: Partial<WorksheetField>): WorksheetField => ({
  id: "f",
  label: "欄",
  kind: "text",
  options: [],
  placeholder: "",
  section: "",
  wide: false,
  ...patch,
});
const sheetOf = (f: WorksheetField): WorksheetDefinition => ({
  title: "ワークシート",
  description: "",
  fields: [f],
});
const convert = (
  f: WorksheetField,
  type: Parameters<typeof convertEmbedValue>[2],
  value: unknown,
) => convertEmbedValue(sheetOf(f), f, type, value);

const text = field({ kind: "text" });
const single = field({ kind: "single", options: ["赤", "青", "黄"] });
const multiple = field({ kind: "multiple", options: ["赤", "青", "黄"] });
const order = field({ kind: "order", options: ["一", "二", "三"] });
const check = field({ kind: "checkbox" });
const radar = field({
  kind: "radar",
  radar: { axes: ["A", "B", "C"], series: ["自分"], min: 1, max: 5 },
});
const drawing = field({ kind: "drawing" });
const free = field({ kind: "free" });

describe("value types fit only their field kinds", () => {
  it("follows the table in docs/embed-apps.md", () => {
    const all = [text, single, multiple, order, check, radar, drawing, free];
    const fits = (type: Parameters<typeof embedTypeFitsField>[0]) =>
      all.filter((f) => embedTypeFitsField(type, f)).map((f) => f.kind);
    expect(fits("text")).toEqual(["text"]);
    expect(fits("image")).toEqual(["drawing", "free"]);
    expect(fits("choice")).toEqual(["single"]);
    expect(fits("choices")).toEqual(["multiple"]);
    expect(fits("check")).toEqual(["checkbox"]);
    expect(fits("order")).toEqual(["order"]);
    expect(fits("numbers")).toEqual(["radar"]);
  });
  it("refuses a value sent for a field of another kind", () => {
    expect(convert(single, "text", "赤")).toEqual({
      ok: false,
      reason: "type-mismatch",
    });
  });
});

describe("convertEmbedValue", () => {
  it("text: strings up to 2000 characters, never truncated", () => {
    expect(convert(text, "text", "まとめ")).toEqual({
      ok: true,
      value: "まとめ",
    });
    expect(convert(text, "text", "")).toEqual({ ok: true, value: "" });
    expect(convert(text, "text", "あ".repeat(2001))).toEqual({
      ok: false,
      reason: "too-long",
    });
    expect(convert(text, "text", 42)).toEqual({
      ok: false,
      reason: "type-mismatch",
    });
  });
  it("choice: an option's wording becomes its index", () => {
    expect(convert(single, "choice", "青")).toEqual({ ok: true, value: [1] });
    expect(convert(single, "choice", null)).toEqual({ ok: true, value: [] });
    expect(convert(single, "choice", "緑")).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(convert(single, "choice", 1)).toEqual({
      ok: false,
      reason: "type-mismatch",
    });
  });
  it("choices: options only, without duplicates", () => {
    expect(convert(multiple, "choices", ["黄", "赤"])).toEqual({
      ok: true,
      value: [2, 0],
    });
    expect(convert(multiple, "choices", [])).toEqual({ ok: true, value: [] });
    expect(convert(multiple, "choices", ["赤", "赤"])).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(convert(multiple, "choices", ["紫"])).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(convert(multiple, "choices", "赤")).toEqual({
      ok: false,
      reason: "type-mismatch",
    });
  });
  it("order: every option exactly once (or empty)", () => {
    expect(convert(order, "order", ["三", "一", "二"])).toEqual({
      ok: true,
      value: [2, 0, 1],
    });
    expect(convert(order, "order", [])).toEqual({ ok: true, value: [] });
    expect(convert(order, "order", ["三", "一"])).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(convert(order, "order", ["三", "一", "四"])).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
  it("check: booleans only", () => {
    expect(convert(check, "check", true)).toEqual({ ok: true, value: true });
    expect(convert(check, "check", "true")).toEqual({
      ok: false,
      reason: "type-mismatch",
    });
  });
  it("numbers: integers in range, axes×series long (or empty)", () => {
    expect(convert(radar, "numbers", [1, null, 5])).toEqual({
      ok: true,
      value: [1, null, 5],
    });
    expect(convert(radar, "numbers", [])).toEqual({ ok: true, value: [] });
    for (const bad of [
      [1, 2],
      [1, 2, 6],
      [0, 2, 3],
      [1.5, 2, 3],
    ])
      expect(convert(radar, "numbers", bad)).toEqual({
        ok: false,
        reason: "invalid",
      });
    expect(convert(radar, "numbers", ["1", 2, 3])).toEqual({
      ok: false,
      reason: "type-mismatch",
    });
  });
  it("image: PNG/JPEG data URLs go to the browser for conversion", () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    expect(convert(drawing, "image", png)).toEqual({ ok: true, image: png });
    expect(convert(free, "image", png)).toEqual({ ok: true, image: png });
    expect(convert(drawing, "image", "")).toEqual({ ok: true, value: "" });
    for (const bad of [
      "data:image/svg+xml;base64,PHN2Zz4=",
      "https://example.com/a.png",
      "data:image/png;base64,not base64!",
    ])
      expect(convert(drawing, "image", bad)).toEqual({
        ok: false,
        reason: "invalid",
      });
    expect(
      convert(
        drawing,
        "image",
        `data:image/png;base64,${"A".repeat(EMBED_IMAGE_INPUT_MAX)}`,
      ),
    ).toEqual({ ok: false, reason: "too-long" });
  });
});

describe("values handed back to the app", () => {
  it("uses the same shapes the app sends", () => {
    expect(embedValueForApp(text, "text", "まとめ")).toBe("まとめ");
    expect(embedValueForApp(single, "choice", [2])).toBe("黄");
    expect(embedValueForApp(single, "choice", [])).toBeNull();
    expect(embedValueForApp(multiple, "choices", [0, 2])).toEqual(["赤", "黄"]);
    // a deleted option (-1) is left out rather than invented
    expect(embedValueForApp(order, "order", [2, -1, 0])).toEqual(["三", "一"]);
    expect(embedValueForApp(check, "check", true)).toBe(true);
    expect(embedValueForApp(radar, "numbers", [1, 2, 3])).toEqual([1, 2, 3]);
    expect(
      embedValueForApp(drawing, "image", "data:image/jpeg;base64,/9j/x"),
    ).toBe("data:image/jpeg;base64,/9j/x");
    expect(embedValueForApp(drawing, "image", undefined)).toBe("");
    expect(embedValueForApp(single, "text", [1])).toBeUndefined();
  });
});

describe("messages", () => {
  it("reads hello, ignoring unknown versions and oversize declarations", () => {
    expect(
      parseEmbedHello({
        type: "vhslide-embed:hello",
        version: 1,
        app: { name: "  アプリ  " },
        outputs: [
          { key: "a", label: "A", type: "text" },
          { key: "bad key", label: "B", type: "text" },
        ],
        wantsState: true,
      }),
    ).toEqual({
      appName: "アプリ",
      outputs: [{ key: "a", label: "A", type: "text" }],
      wantsState: true,
    });
    expect(
      parseEmbedHello({ type: "vhslide-embed:hello", version: 2, outputs: [] }),
    ).toBeNull();
    expect(
      parseEmbedHello({
        type: "vhslide-embed:hello",
        version: 1,
        outputs: [{ key: "a", label: "x".repeat(30_000), type: "text" }],
      }),
    ).toBeNull();
    expect(
      parseEmbedHello({
        type: "vhslide-embed:hello",
        version: 1,
        outputs: Array.from({ length: 51 }, (_, i) => ({
          key: `k${i}`,
          type: "text",
        })),
      }),
    ).toBeNull();
    expect(parseEmbedHello({ type: "vhslide-embed:other" })).toBeNull();
    expect(parseEmbedHello("vhslide-embed:hello")).toBeNull();
  });
  it("reads output only with a well-formed key and a value", () => {
    expect(
      parseEmbedOutput({
        type: "vhslide-embed:output",
        version: 1,
        key: "a",
        value: 1,
      }),
    ).toEqual({ key: "a", value: 1 });
    expect(
      parseEmbedOutput({ type: "vhslide-embed:output", version: 1, key: "a" }),
    ).toBeNull();
    expect(
      parseEmbedOutput({
        type: "vhslide-embed:output",
        version: 1,
        key: "../fieldId",
        value: "x",
      }),
    ).toBeNull();
    expect(
      isEmbedStateSave({ type: "vhslide-embed:state-save", version: 1 }),
    ).toBe(true);
  });
});

describe("who may save", () => {
  const base = {
    interactive: true,
    editing: false,
    enabled: true,
    host: false,
    readOnly: false,
  };
  it("only a signed-in respondent in a live view", () => {
    expect(embedRole(base)).toBe("respondent");
    expect(embedRole({ ...base, host: true })).toBe("host");
    expect(embedRole({ ...base, editing: true })).toBe("host");
    expect(embedRole({ ...base, enabled: false })).toBe("viewer");
    expect(embedRole({ ...base, readOnly: true })).toBe("viewer");
    expect(embedRole({ ...base, interactive: false })).toBe("viewer");
  });
});

describe("rate window", () => {
  it("allows a fixed number per minute", () => {
    const w = new EmbedRateWindow(3);
    expect([w.allow(0), w.allow(1), w.allow(2), w.allow(3)]).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(w.allow(60_001)).toBe(true);
  });
});
