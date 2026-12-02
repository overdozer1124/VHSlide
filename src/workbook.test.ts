import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { sample, parseDeck, duplicateRowGroup, blank } from "./model";
import {
  activeSheet,
  changeSheet,
  sheetDeck,
  mergeSheet,
  appendSlidesAsRow,
  placeSlidesInRow,
  appendJsonRows,
  extractRowDeck,
} from "./workbook";
import {
  balancedGrid,
  matchesFilter,
  emptyFilter,
  toggleFilterSlide,
  toggleFilterGroup,
  groupSelection,
} from "./mapFilter";
import {
  createSharedDeck,
  readSharedDeck,
  applyDeckChange,
  LOCAL_CHANGE,
  sharedText,
} from "./sharedDeck";

describe("sheets and filtered maps", () => {
  it("extracts one row as a standalone deck re-based to row 0", () => {
    const book = sample();
    book.sheets = [{ id: "main", name: "メイン" }];
    const sheet = book.sheets[0];
    sheet.rowLabels = { "0": "導入", "1": "本題" };
    sheet.columnLabels = { "0": "話題" };
    sheet.hiddenRows = { "1": true };
    book.routes = [
      { id: "r1", name: "発表", slides: book.slides.map((s) => s.id) },
      { id: "r2", name: "別", slides: [book.slides[0].id] },
    ];
    const rowIds = book.slides.filter((s) => s.y === 1).map((s) => s.id);
    book.rowSelections = [book.slides[0].id, ...rowIds.slice(0, 1)];
    const out = extractRowDeck(book, 1);
    expect(out.slides).toHaveLength(rowIds.length);
    expect(out.slides.every((s) => s.y === 0)).toBe(true);
    expect(out.slides.map((s) => s.id).sort()).toEqual([...rowIds].sort());
    expect(out.sheets).toHaveLength(1);
    expect(out.sheets![0].rowLabels).toEqual({ "0": "本題" });
    expect(out.sheets![0].columnLabels).toEqual({ "0": "話題" });
    expect(out.sheets![0].hiddenRows).toBeUndefined();
    expect(out.activeSheetId).toBe(sheet.id);
    expect(out.routes).toHaveLength(1);
    expect(out.routes![0].slides.sort()).toEqual([...rowIds].sort());
    expect(out.rowSelections).toEqual(rowIds.slice(0, 1));
    expect(parseDeck(JSON.stringify(out)).slides).toHaveLength(rowIds.length);
    // Appending the extracted row back adds it as a fresh row of copies.
    const back = appendJsonRows(sample(), out, "main");
    expect(back.slides.length).toBe(book.slides.length + rowIds.length);
  });
  it("extracts a reordered row without breaking deck validation", () => {
    const book = sample();
    book.sheets = [
      {
        id: "main",
        name: "メイン",
        // Identities left behind by a row reorder: row 0 is really "1".
        rowIds: { "0": "1", "1": "2", "2": "0" },
      },
    ];
    const out = extractRowDeck(book, 0);
    // The append path does not carry row identities, and a lone remapped
    // identity would collide with the default identities in parseDeck.
    expect(out.sheets![0].rowIds).toBeUndefined();
    expect(() => parseDeck(JSON.stringify(out))).not.toThrow();
  });
  it("extracts an empty row as a deck with no slides", () => {
    const out = extractRowDeck(sample(), 99);
    expect(out.slides).toEqual([]);
    expect(out.routes).toBeUndefined();
  });

  it("appends JSON sheets below the current sheet, preserving grids, labels and internal links", () => {
    const target = sample();
    const source = changeSheet(sample(), "add");
    const firstSheet = source.sheets![0];
    const secondSheet = source.sheets![1];
    firstSheet.rowLabels = { "0": "導入" };
    firstSheet.columnLabels = { "0": "話題" };
    secondSheet.rowLabels = { "0": "まとめ" };
    const first = source.slides.find(
      (s) => (s.sheetId ?? "main") === firstSheet.id,
    )!;
    const second = source.slides.find((s) => s.sheetId === secondSheet.id)!;
    first.elements[0].link = { slideId: second.id };
    const result = appendJsonRows(target, source, "main");
    const added = result.slides.slice(target.slides.length);
    const oldRows = Math.max(...target.slides.map((s) => s.y)) + 1;
    expect(added.find((s) => s.title === first.title)?.y).toBe(
      first.y + oldRows,
    );
    expect(added.at(-1)?.y).toBe(oldRows + 2);
    expect(added[0].elements[0].link?.slideId).toBe(added.at(-1)?.id);
    expect(result.sheets![0].rowLabels![String(oldRows)]).toBe("導入");
    expect(result.sheets![0].rowLabels![String(oldRows + 2)]).toBe("まとめ");
    expect(result.sheets![0].columnLabels!["0"]).toBe("話題");
    expect(parseDeck(JSON.stringify(result)).slides).toHaveLength(
      target.slides.length + source.slides.length,
    );
    expect(new Set(result.slides.map((s) => s.id)).size).toBe(
      result.slides.length,
    );
    expect(() =>
      appendJsonRows(
        { ...target, slides: [{ ...target.slides[0], y: 99 }] },
        source,
        "main",
      ),
    ).toThrow("100行");
  });
  it("isolates sheets at identical coordinates and roundtrips names, ordering and active choice", () => {
    const original = sample(),
      added = changeSheet(original, "add");
    expect(sheetDeck(added).slides).toHaveLength(1);
    const id = activeSheet(added).id;
    const current = sheetDeck(added);
    const edited = mergeSheet(added, {
      ...current,
      slides: [{ ...current.slides[0], title: "別の作品" }],
    });
    expect(sheetDeck({ ...edited, activeSheetId: "main" }).slides).toEqual(
      original.slides,
    );
    let copied = changeSheet(edited, "duplicate", id);
    expect(activeSheet(copied).id).not.toBe(id);
    expect(sheetDeck(copied).slides[0].title).toBe("別の作品");
    expect(sheetDeck(copied).slides[0].id).not.toBe(current.slides[0].id);
    copied = changeSheet(copied, "rename", id, "練習");
    copied = changeSheet(copied, "left", activeSheet(copied).id);
    expect(parseDeck(JSON.stringify(copied))).toEqual(copied);
    expect(
      parseDeck(JSON.stringify(changeSheet(copied, "delete", id))).sheets,
    ).toHaveLength(2);
    expect(() => changeSheet(original, "delete")).toThrow();
  });
  it("moves sheets across several tabs atomically, keeps contents and active choice, and undoes once", () => {
    let book = sample();
    for (let i = 0; i < 3; i++) book = changeSheet(book, "add");
    const ids = book.sheets!.map((s) => s.id);
    const moved = changeSheet(book, "after", ids[0], ids[3]);
    expect(moved.sheets!.map((s) => s.id)).toEqual([
      ids[1],
      ids[2],
      ids[3],
      ids[0],
    ]);
    expect(moved.slides).toBe(book.slides);
    expect(moved.activeSheetId).toBe(book.activeSheetId);
    expect(changeSheet(moved, "before", ids[0], ids[1]).sheets).toEqual(
      book.sheets,
    );
    expect(changeSheet(book, "before", ids[0], ids[1])).toBe(book);
    expect(changeSheet(book, "after", ids[0], ids[0])).toBe(book);
    expect(() => changeSheet(book, "after", ids[0], "missing")).toThrow();
    const doc = createSharedDeck(book);
    const undo = new Y.UndoManager(doc.getMap("sheets"), {
      trackedOrigins: new Set([LOCAL_CHANGE]),
    });
    applyDeckChange(doc, book, moved);
    expect(readSharedDeck(doc).sheets).toEqual(moved.sheets);
    undo.undo();
    expect(readSharedDeck(doc).sheets).toEqual(book.sheets);
  });
  it("duplicates an entire sparse row repeatedly with unique IDs, shifts following rows once, and rejects limits atomically", () => {
    const original = sample(),
      next = duplicateRowGroup(original, 0, 5);
    expect(next.slides).toHaveLength(original.slides.length + 15);
    for (let y = 1; y <= 5; y++)
      expect(next.slides.filter((s) => s.y === y).map((s) => s.x)).toEqual([
        0, 1, 2,
      ]);
    expect(next.slides.find((s) => s.id === original.slides[3].id)!.y).toBe(6);
    expect(
      new Set(
        next.slides.flatMap((s) => [s.id, ...s.elements.map((e) => e.id)]),
      ).size,
    ).toBe(next.slides.reduce((n, s) => n + 1 + s.elements.length, 0));
    for (const n of [0, -1, 1.5, 99])
      expect(() => duplicateRowGroup(original, 0, n)).toThrow();
    expect(original.slides).toHaveLength(5);
  });
  it("keeps a four-page column in a 2 by 2 virtual grid without changing coordinates", () => {
    const slides = Array.from({ length: 4 }, (_, y) => blank(0, y));
    const selected = slides.filter((s) =>
      matchesFilter(s, { ids: [], rows: [], columns: [0] }),
    );
    expect(balancedGrid(selected.length)).toEqual({ cols: 2, rows: 2 });
    for (let n = 1; n <= 1000; n++) {
      const g = balancedGrid(n);
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n);
      expect(Math.abs(g.cols - g.rows)).toBeLessThanOrEqual(1);
    }
    expect(slides.map((s) => s.y)).toEqual([0, 1, 2, 3]);
  });

  it("selects real rows and columns, supports individual exclusions, and toggles groups back off", () => {
    const pages = Array.from({ length: 6 }, (_, i) =>
      blank(i % 2, Math.floor(i / 2)),
    );
    const column = pages.filter((s) => s.x === 0),
      row = pages.filter((s) => s.y === 1);
    let filter = toggleFilterGroup(emptyFilter(), column, "columns", 0);
    expect(pages.filter((s) => matchesFilter(s, filter))).toEqual(column);
    filter = toggleFilterSlide(filter, column[1]);
    expect(groupSelection(column, filter)).toBe("mixed");
    expect(matchesFilter(column[1], filter)).toBe(false);
    filter = toggleFilterGroup(filter, row, "rows", 1);
    expect(row.every((s) => matchesFilter(s, filter))).toBe(true);
    filter = toggleFilterGroup(filter, row, "rows", 1);
    expect(row.some((s) => matchesFilter(s, filter))).toBe(false);
    filter = toggleFilterGroup(filter, column, "columns", 0);
    expect(column.every((s) => matchesFilter(s, filter))).toBe(true);
    filter = toggleFilterGroup(filter, column, "columns", 0);
    expect(pages.some((s) => matchesFilter(s, filter))).toBe(false);
  });
  it("merges simultaneous sheet additions and edits, preserving local-only sheet choice and own-only undo", () => {
    const base = sample(),
      a = createSharedDeck(base),
      b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a), "server");
    const undo = new Y.UndoManager([a.getMap("slides"), a.getMap("sheets")], {
      trackedOrigins: new Set([LOCAL_CHANGE]),
    });
    const added = changeSheet(base, "add"),
      other = changeSheet(base, "add");
    applyDeckChange(a, base, added);
    applyDeckChange(b, base, other);
    sharedText(b, base.slides[0].id, base.slides[0].elements[0].id)!.insert(
      0,
      "相手の入力",
    );
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b), "server");
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a), "server");
    const result = readSharedDeck(a);
    expect(result.sheets).toHaveLength(3);
    expect(result.slides).toHaveLength(7);
    expect(result.activeSheetId).toBeUndefined();
    expect(parseDeck(JSON.stringify(result))).toEqual(result);
    undo.undo();
    expect(readSharedDeck(a).sheets).toHaveLength(2);
    expect(
      sharedText(
        a,
        base.slides[0].id,
        base.slides[0].elements[0].id,
      )!.toString(),
    ).toContain("相手の入力");
  });
});

it("copies headings into a duplicated sheet, keeps empty sheets clean and rejects invalid header metadata", () => {
  const book = sample();
  book.sheets = [
    {
      id: "main",
      name: "シート1",
      rowLabels: { 0: "1班" },
      columnLabels: { 1: "結果" },
      showRowAccounts: true,
    },
  ];
  const copy = changeSheet(book, "duplicate");
  expect(copy.sheets?.[1]).toMatchObject({
    rowLabels: { 0: "1班" },
    columnLabels: { 1: "結果" },
    showRowAccounts: true,
  });
  expect(changeSheet(book, "add").sheets?.[1].rowLabels).toBeUndefined();
  expect(parseDeck(JSON.stringify(copy)).sheets).toEqual(copy.sheets);
  for (const patch of [
    { rowLabels: { 100: "範囲外" } },
    { columnLabels: { 0: "あ".repeat(81) } },
    { showRowAccounts: "yes" },
  ]) {
    expect(() =>
      parseDeck(
        JSON.stringify({ ...book, sheets: [{ ...book.sheets![0], ...patch }] }),
      ),
    ).toThrow();
  }
});

describe("placeSlidesInRow", () => {
  const importedPages = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      ...blank(i, 0),
      title: `取り込み ${i + 1}`,
    }));

  it("replaces only the target row's pages", () => {
    const book = sample();
    const target = book.slides[0];
    const next = placeSlidesInRow(book, importedPages(2), "main", target.y, "replace");
    const inRow = next.slides.filter((s) => s.y === target.y);
    expect(inRow.map((s) => s.title)).toEqual(["取り込み 1", "取り込み 2"]);
    expect(inRow.map((s) => s.x)).toEqual([0, 1]);
    expect(next.slides.filter((s) => s.y !== target.y)).toEqual(
      book.slides.filter((s) => s.y !== target.y),
    );
  });

  it("appends after the row's last page", () => {
    const book = sample();
    const target = book.slides[0];
    const rowCount = book.slides.filter((s) => s.y === target.y).length;
    const next = placeSlidesInRow(book, importedPages(2), "main", target.y, "append");
    const inRow = next.slides
      .filter((s) => s.y === target.y)
      .sort((a, b) => a.x - b.x);
    expect(inRow).toHaveLength(rowCount + 2);
    expect(inRow.slice(rowCount).map((s) => s.title)).toEqual([
      "取り込み 1",
      "取り込み 2",
    ]);
  });

  it("fills an empty row from x=0", () => {
    const book = sample();
    const next = placeSlidesInRow(book, importedPages(1), "main", 42, "append");
    const placed = next.slides[next.slides.length - 1];
    expect([placed.x, placed.y]).toEqual([0, 42]);
  });
});

describe("appendSlidesAsRow", () => {
  const importedPages = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      ...blank(i, 0),
      title: `取り込み ${i + 1}`,
    }));

  it("appends imported pages as a new bottom row and labels it", () => {
    const book = sample();
    const bottom = Math.max(...book.slides.map((s) => s.y));
    const next = appendSlidesAsRow(book, importedPages(3), "main", "資料");
    const placed = next.slides.slice(book.slides.length);
    expect(next.slides.slice(0, book.slides.length)).toEqual(book.slides);
    expect(placed.map((s) => [s.x, s.y])).toEqual([
      [0, bottom + 1],
      [1, bottom + 1],
      [2, bottom + 1],
    ]);
    expect(placed.every((s) => s.sheetId === undefined)).toBe(true);
    expect(next.sheets?.[0].rowLabels?.[String(bottom + 1)]).toBe("資料");
    const parsed = parseDeck(JSON.stringify(next));
    expect(parsed.slides).toHaveLength(book.slides.length + 3);
    expect(parsed.sheets?.[0].rowLabels?.[String(bottom + 1)]).toBe("資料");
  });

  it("targets only the chosen sheet and stamps its id when sheets exist", () => {
    const book = changeSheet(sample(), "add");
    const target = book.sheets![1].id;
    const next = appendSlidesAsRow(book, importedPages(2), target);
    const placed = next.slides.slice(book.slides.length);
    expect(placed.map((s) => [s.x, s.y, s.sheetId])).toEqual([
      [0, 1, target],
      [1, 1, target],
    ]);
    expect(next.slides.filter((s) => (s.sheetId ?? "main") === "main")).toEqual(
      book.slides.filter((s) => (s.sheetId ?? "main") === "main"),
    );
    expect(() => parseDeck(JSON.stringify(next))).not.toThrow();
  });

  it("refuses empty imports, page overflow and a 101st row", () => {
    const book = sample();
    expect(() => appendSlidesAsRow(book, [], "main")).toThrow();
    expect(() => appendSlidesAsRow(book, importedPages(1001), "main")).toThrow(
      "作品全体で1000ページまでです。",
    );
    const tall: typeof book = { ...book, slides: [{ ...blank(0, 99) }] };
    expect(() => appendSlidesAsRow(tall, importedPages(1), "main")).toThrow(
      "縦は100マスまでです。",
    );
  });
});
