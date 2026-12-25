import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDeck, serializeDeck } from "../model";
import type { Deck } from "../model";
import {
  LessonSpecError,
  buildFixRequest,
  createLessonPackage,
  importSpecText,
  importSpecValue,
  lessonSpecSchema,
  readLessonPackage,
  validateSpec,
  BLOCK_TYPES,
  FIELD_KINDS,
} from "./index";
import type { LessonSpec } from "./index";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) =>
  readFileSync(join(here, "fixtures", name), "utf8");

function loadSpec(name: string): LessonSpec {
  return JSON.parse(fixture(name)) as LessonSpec;
}

function loadAssets(dir: string): Map<string, { bytes: Uint8Array }> {
  const assets = new Map<string, { bytes: Uint8Array }>();
  for (const file of readdirSync(join(here, "fixtures", dir)))
    assets.set(`assets/${file}`, {
      bytes: new Uint8Array(
        readFileSync(join(here, "fixtures", dir, file)),
      ),
    });
  return assets;
}

/** Replace every generated id with a positional placeholder so decks
 * built by different builders (random vs deterministic ids) can be
 * compared for meaning: structure, geometry, text, images, fields. */
function canonical(deck: Deck): unknown {
  const slideIds = new Map(deck.slides.map((s, i) => [s.id, `slide${i}`]));
  return {
    title: deck.title,
    slides: deck.slides.map((slide, si) => ({
      id: slideIds.get(slide.id),
      x: slide.x,
      y: slide.y,
      title: slide.title,
      background: slide.background,
      speakerNotes: slide.speakerNotes ?? null,
      elements: slide.elements.map((el, ei) => {
        const base: Record<string, unknown> = { ...el, id: `el${si}-${ei}` };
        if (el.responseField)
          base.responseField = {
            ...el.responseField,
            deckId: "D",
            worksheetId: "W",
          };
        if (el.worksheet)
          base.worksheet = { ...el.worksheet, deckId: "D", worksheetId: "W" };
        if (el.chart)
          base.chart = {
            ...el.chart,
            series: el.chart.series.map((s, i) => ({ ...s, id: `cs${i}` })),
          };
        return base;
      }),
    })),
  };
}

describe("lesson engine regression (past verified specs)", () => {
  for (const [name, dir] of [
    ["eiyouso", "eiyouso-assets"],
    ["shokuji", "shokuji-assets"],
  ] as const) {
    it(`${name}: builds the same deck as the original builder`, () => {
      const spec = loadSpec(`${name}.spec.json`);
      const expected = parseDeck(fixture(`${name}.expected.json`));
      const { deck } = importSpecValue(spec, loadAssets(dir));
      expect(canonical(deck)).toEqual(canonical(expected));
    });
    it(`${name}: the same spec builds byte-identical output twice`, () => {
      const spec = loadSpec(`${name}.spec.json`);
      const first = importSpecValue(spec, loadAssets(dir)).deck;
      const second = importSpecValue(spec, loadAssets(dir)).deck;
      expect(serializeDeck(first)).toBe(serializeDeck(second));
    });
  }
});

describe("lesson engine validation", () => {
  it("rejects the NotebookLM failure file as NOT_LESSONSPEC and writes a fix request", () => {
    let caught: unknown;
    try {
      importSpecText(fixture("notebooklm-failure.spec.json"));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(LessonSpecError);
    const errors = (caught as LessonSpecError).errors;
    expect(errors[0].code).toBe("NOT_LESSONSPEC");
    const request = buildFixRequest(errors);
    expect(request).toContain("NOT_LESSONSPEC");
    expect(request).toContain("ファイル全体をもう一度出力してください");
    expect(request).toContain("vhslide-lessonspec");
  });

  it("reports unknown block types, field references, duplicates and sections", () => {
    const base = loadSpec("eiyouso.spec.json") as unknown as Record<string, any>;
    const bad = JSON.parse(JSON.stringify(base));
    bad.worksheet.fields.push({ ...bad.worksheet.fields[0] });
    bad.slides[0].blocks.push({ type: "quiz", text: "x" });
    bad.slides[0].blocks.push({ type: "question", field: "no-such-field" });
    const { errors } = validateSpec(bad);
    const codes = errors.map((e) => e.code);
    expect(codes).toContain("DUPLICATE_FIELD_ID");
    expect(codes).toContain("UNKNOWN_BLOCK_TYPE");
    expect(codes).toContain("UNKNOWN_FIELD_REF");
    const unknown = errors.find((e) => e.code === "UNKNOWN_BLOCK_TYPE");
    expect(unknown?.expected).toContain("question");
    expect(unknown?.actual).toBe("quiz");

    const sectioned = JSON.parse(JSON.stringify(base));
    delete sectioned.worksheet.fields[0].section;
    expect(
      validateSpec(sectioned).errors.map((e) => e.code),
    ).toContain("SECTION_INCOMPLETE");
  });

  it("normalizes fenced, prose-wrapped JSON with trailing commas and reports warnings", () => {
    const spec = loadSpec("eiyouso.spec.json");
    const text =
      "こちらがスペックです。\n```json\n" +
      JSON.stringify(spec).replace(/}$/, ",}") +
      "\n```\n以上です。";
    const { warnings, deck } = importSpecText(text, loadAssets("eiyouso-assets"));
    expect(warnings.length).toBeGreaterThan(0);
    expect(deck.title).toBe(spec.title);
  });

  it("detects truncated paste input", () => {
    const spec = loadSpec("eiyouso.spec.json");
    const text = JSON.stringify(spec).slice(0, 400);
    let caught: unknown;
    try {
      importSpecText(text);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(LessonSpecError);
    expect((caught as LessonSpecError).errors[0].code).toBe(
      "OUTPUT_TRUNCATED",
    );
  });

  it("turns image blocks without an asset into frames", () => {
    const spec = loadSpec("eiyouso.spec.json");
    const framed = JSON.parse(JSON.stringify(spec)) as LessonSpec;
    framed.slides.push({
      title: "実験の様子",
      at: [0, 9],
      blocks: [
        {
          type: "image",
          note: "斜面を下る台車の写真",
          source: "教科書p.34 図2",
          fileName: "cart.png",
        },
      ],
    });
    const { deck, report } = importSpecValue(framed, loadAssets("eiyouso-assets"));
    expect(report.frames).toHaveLength(1);
    expect(report.frames[0].fileName).toBe("cart.png");
    const element = deck.slides[deck.slides.length - 1].elements.find(
      (e) => e.id === report.frames[0].elementId,
    );
    expect(element?.type).toBe("shape");
    expect(element?.text).toContain("教科書p.34 図2");
  });

  it("keeps the published schema in step with the validator constants", () => {
    const blockEnum = (lessonSpecSchema.properties.slides.items.properties.blocks.items.properties.type as { enum: readonly string[] }).enum;
    expect([...blockEnum]).toEqual([...BLOCK_TYPES]);
    const kindEnum = (lessonSpecSchema.properties.worksheet.properties.fields.items.properties.kind as { enum: readonly string[] }).enum;
    expect([...kindEnum]).toEqual([...FIELD_KINDS]);
  });
});

describe("lesson packages", () => {
  it("round-trips a package with matching hashes", async () => {
    const spec = loadSpec("eiyouso.spec.json");
    const assets = loadAssets("eiyouso-assets");
    const bytes = await createLessonPackage(
      spec,
      new Map(
        [...assets].map(([name, a]) => [
          name.split("/").pop()!,
          { bytes: a.bytes, provenance: "textbook" as const },
        ]),
      ),
    );
    const read = await readLessonPackage(bytes);
    expect(read.spec).toEqual(JSON.parse(JSON.stringify(spec)));
    expect(read.assets.size).toBe(assets.size);
    expect(read.manifest.format).toBe("vhslide-lesson");
    expect(read.manifest.files.every((f) => f.sha256.length === 64)).toBe(true);
  });

  it("rejects a tampered package", async () => {
    const spec = loadSpec("eiyouso.spec.json");
    const bytes = await createLessonPackage(spec, new Map());
    const tampered = bytes.slice();
    tampered[tampered.length - 30] ^= 0xff;
    await expect(readLessonPackage(tampered)).rejects.toBeInstanceOf(
      LessonSpecError,
    );
  });

  it("flags a referenced image that is absent from the package", async () => {
    const spec = loadSpec("eiyouso.spec.json");
    const bytes = await createLessonPackage(spec, new Map());
    const read = await readLessonPackage(bytes);
    const { errors } = validateSpec(read.spec, {
      assets: new Set(read.assets.keys()),
      missingImageIsError: true,
    });
    expect(errors.map((e) => e.code)).toContain("IMAGE_MISSING");
  });
});
