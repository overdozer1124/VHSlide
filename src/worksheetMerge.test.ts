import { describe, expect, it } from "vitest";
import { blank, type Deck, type Element } from "./model";
import { mergedFieldMap, rebindMergedWorksheet } from "./worksheetMerge";
import {
  appendWorksheetFields,
  type WorksheetDefinition,
  type WorksheetField,
} from "./worksheets";
import { rewriteFormBindings } from "./formAdoption";

const DECK = "123e4567-e89b-42d3-a456-426614174000";
const OTHER_DECK = "123e4567-e89b-42d3-a456-426614174009";
const SOURCE = "123e4567-e89b-42d3-a456-426614174001";
const TARGET = "123e4567-e89b-42d3-a456-426614174002";
const field = (id: string, label = id): WorksheetField => ({
  id,
  label,
  kind: "text",
  options: [],
  placeholder: "",
  section: "",
  wide: false,
});
const sheet = (fields: WorksheetField[]): WorksheetDefinition => ({
  title: "シート",
  description: "",
  fields,
});

describe("worksheet merge re-points the slide's links", () => {
  const target = sheet([field("a"), field("shared")]);
  const source = sheet([field("shared", "元の欄"), field("b")]);
  const { definition: after } = appendWorksheetFields(
    target,
    source,
    source.fields,
    true,
  );
  const fieldMap = mergedFieldMap(target, source, after);

  it("reads the mapping from the merged definition (collisions get new ids)", () => {
    expect(fieldMap.get("b")).toBe("b");
    expect(fieldMap.get("shared")).not.toBe("shared");
    expect(after.fields.some((f) => f.id === fieldMap.get("shared"))).toBe(
      true,
    );
  });

  it("moves answer fields, field charts and app outputs to the target", () => {
    const shape = {
      type: "shape",
      x: 0,
      y: 0,
      w: 100,
      h: 100,
    } as const;
    const slide = blank(0, 0);
    slide.elements = [
      {
        ...shape,
        id: "rf",
        responseField: {
          source: "worksheet",
          deckId: DECK,
          worksheetId: SOURCE,
          field: field("shared", "元の欄"),
          showLabel: true,
        },
      },
      {
        ...shape,
        id: "chart",
        type: "chart",
        worksheetResult: { deckId: DECK, worksheetId: SOURCE, fieldId: "b" },
      },
      {
        ...shape,
        id: "app",
        embed: {
          url: "https://example.com/",
          outputs: [
            { key: "x", deckId: DECK, worksheetId: SOURCE, fieldId: "shared" },
            { key: "y", deckId: DECK, worksheetId: TARGET, fieldId: "a" },
            { key: "z", deckId: OTHER_DECK, worksheetId: SOURCE, fieldId: "b" },
          ],
        },
      },
    ] as Element[];
    const book: Deck = { version: 1, title: "授業", slides: [slide] };
    const next = rebindMergedWorksheet(book, {
      deckId: DECK,
      sourceId: SOURCE,
      targetId: TARGET,
      fieldMap,
      fields: after.fields,
    });
    const [rf, chart, app] = next.slides[0].elements;
    const newShared = fieldMap.get("shared")!;
    expect(rf.responseField).toMatchObject({
      worksheetId: TARGET,
      field: { id: newShared, label: "元の欄" },
    });
    expect(chart.worksheetResult).toEqual({
      deckId: DECK,
      worksheetId: TARGET,
      fieldId: "b",
    });
    expect(app.embed?.outputs).toEqual([
      { key: "x", deckId: DECK, worksheetId: TARGET, fieldId: newShared },
      { key: "y", deckId: DECK, worksheetId: TARGET, fieldId: "a" },
      { key: "z", deckId: OTHER_DECK, worksheetId: SOURCE, fieldId: "b" },
    ]);
    // Nothing to move: the same deck object comes back.
    expect(
      rebindMergedWorksheet(next, {
        deckId: DECK,
        sourceId: SOURCE,
        targetId: TARGET,
        fieldMap,
        fields: after.fields,
      }),
    ).toBe(next);
  });
});

describe("copying a work re-points app outputs with its worksheets", () => {
  it("follows the re-registered worksheet and leaves unknown ones", () => {
    const slide = blank(0, 0);
    slide.elements = [
      {
        id: "app",
        type: "shape",
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        embed: {
          url: "https://example.com/",
          outputs: [
            { key: "x", deckId: OTHER_DECK, worksheetId: SOURCE, fieldId: "f" },
            { key: "y", deckId: OTHER_DECK, worksheetId: TARGET, fieldId: "g" },
          ],
        },
      } as Element,
    ];
    const book: Deck = { version: 1, title: "授業", slides: [slide] };
    const NEW_SHEET = "123e4567-e89b-42d3-a456-4266141740aa";
    const next = rewriteFormBindings(
      book,
      DECK,
      new Map([[`${OTHER_DECK}:${SOURCE}`, NEW_SHEET]]),
      new Map(),
    );
    expect(next.slides[0].elements[0].embed?.outputs).toEqual([
      { key: "x", deckId: DECK, worksheetId: NEW_SHEET, fieldId: "f" },
      { key: "y", deckId: OTHER_DECK, worksheetId: TARGET, fieldId: "g" },
    ]);
  });
});
