import { copyPages } from "./structureData.ts";
import type { Deck, Sheet, Slide } from "./model";
import { blank, MAX_SLIDES, uid } from "./model";
export const sheetList = (book: Deck): Sheet[] =>
  book.sheets ?? [{ id: "main", name: "シート1" }];
export const activeSheet = (book: Deck) =>
  sheetList(book).find((s) => s.id === book.activeSheetId) ??
  sheetList(book)[0];
export function sheetDeck(book: Deck): Deck {
  const id = activeSheet(book).id;
  return {
    ...book,
    activeSheetId: id,
    slides: book.slides.filter((s) => (s.sheetId ?? "main") === id),
    rowSelections: book.rowSelections?.filter((id) =>
      book.slides.some(
        (s) => s.id === id && (s.sheetId ?? "main") === activeSheet(book).id,
      ),
    ),
  };
}
export function mergeSheet(book: Deck, next: Deck): Deck {
  const id = next.activeSheetId ?? activeSheet(book).id;
  if (!sheetList(book).some((s) => s.id === id))
    throw new Error("編集していたシートは削除されました。");
  const others = book.slides.filter((s) => (s.sheetId ?? "main") !== id);
  const slides = next.slides.map((s) =>
    id === "main" && s.sheetId === undefined ? s : { ...s, sheetId: id },
  );
  return {
    ...book,
    title: next.title,
    ...(next.sheets === undefined
      ? {}
      : {
          sheets: sheetList(book).map((sheet) =>
            sheet.id === id
              ? (next.sheets!.find((s) => s.id === id) ?? sheet)
              : sheet,
          ),
        }),
    linkedRows: next.linkedRows,
    restrictGuests: next.restrictGuests,
    displayMode: next.displayMode,
    teacherFollowsEasy: next.teacherFollowsEasy,
    guestPageCreation: next.guestPageCreation,
    slides: [...others, ...slides],
    ...(book.rowSelections === undefined && next.rowSelections === undefined
      ? {}
      : {
          rowSelections: [
            ...(book.rowSelections ?? []).filter((page) =>
              others.some((s) => s.id === page),
            ),
            ...(next.rowSelections ?? []),
          ],
        }),
  };
}
export function changeSheet(
  book: Deck,
  action:
    | "add"
    | "duplicate"
    | "delete"
    | "rename"
    | "left"
    | "right"
    | "before"
    | "after",
  id = activeSheet(book).id,
  name?: string,
): Deck {
  const sheets = [...sheetList(book)],
    index = sheets.findIndex((s) => s.id === id);
  if (index < 0) throw new Error("シートが見つかりません。");
  if (action === "add" || action === "duplicate") {
    if (sheets.length >= 50) throw new Error("シートは50枚までです。");
    const newId = uid(),
      source = book.slides.filter((s) => (s.sheetId ?? "main") === id);
    const copies =
      action === "add"
        ? [{ ...blank(0, 0), sheetId: newId }]
        : copyPages(source, uid).map((s) => ({ ...s, sheetId: newId }));
    if (copies.length + book.slides.length > MAX_SLIDES)
      throw new Error(`作品全体で${MAX_SLIDES}ページまでです。`);
    const baseName =
      action === "add"
        ? `シート${sheets.length + 1}`
        : `${sheets[index].name.slice(0, 70)} のコピー`;
    let newName = baseName,
      suffix = 2;
    while (sheets.some((s) => s.name === newName))
      newName = `${baseName} (${suffix++})`;
    sheets.splice(index + 1, 0, {
      ...(action === "duplicate" ? sheets[index] : {}),
      id: newId,
      name: newName,
    });
    return {
      ...book,
      sheets,
      activeSheetId: newId,
      slides: [...book.slides, ...copies],
    };
  }
  if (action === "delete") {
    if (sheets.length === 1) throw new Error("最後のシートは削除できません。");
    sheets.splice(index, 1);
    const slides = book.slides.filter((s) => (s.sheetId ?? "main") !== id);
    return {
      ...book,
      sheets,
      slides,
      activeSheetId:
        id === activeSheet(book).id
          ? sheets[Math.min(index, sheets.length - 1)].id
          : book.activeSheetId,
      rowSelections: book.rowSelections?.filter((page) =>
        slides.some((s) => s.id === page),
      ),
    };
  }
  if (action === "rename") {
    if (!name?.trim() || name.length > 80)
      throw new Error("シート名は1〜80文字で入力してください。");
    if (sheets.some((s) => s.id !== id && s.name === name.trim()))
      throw new Error("同じ名前のシートがあります。");
    sheets[index] = { ...sheets[index], name: name.trim() };
  } else if (action === "before" || action === "after") {
    if (id === name) return book;
    const target = sheets.find((sheet) => sheet.id === name);
    if (!target) throw new Error("移動先のシートが見つかりません。");
    const [moving] = sheets.splice(index, 1);
    sheets.splice(
      sheets.indexOf(target) + (action === "after" ? 1 : 0),
      0,
      moving,
    );
    if (sheets.every((sheet, i) => sheet.id === sheetList(book)[i].id))
      return book;
  } else {
    const to = index + (action === "left" ? -1 : 1);
    if (to < 0 || to >= sheets.length) return book;
    [sheets[index], sheets[to]] = [sheets[to], sheets[index]];
  }
  return { ...book, sheets };
}
/** Append imported pages as one new row at the bottom of a sheet. */
export function appendSlidesAsRow(
  book: Deck,
  imported: Slide[],
  sheetId: string,
  rowLabel?: string,
): Deck {
  if (!imported.length) throw new Error("読み込むページがありません。");
  if (book.slides.length + imported.length > MAX_SLIDES)
    throw new Error(`作品全体で${MAX_SLIDES}ページまでです。`);
  const inSheet = book.slides.filter((s) => (s.sheetId ?? "main") === sheetId);
  const y = inSheet.length ? Math.max(...inSheet.map((s) => s.y)) + 1 : 0;
  if (y > 99) throw new Error("縦は100マスまでです。");
  const placed = imported.map((s, i) => {
    const base: Slide = { ...s, x: i, y };
    if (book.sheets) base.sheetId = sheetId;
    else delete base.sheetId;
    return base;
  });
  const label = rowLabel?.trim().slice(0, 80);
  return {
    ...book,
    ...(label
      ? {
          sheets: sheetList(book).map((sheet) =>
            sheet.id === sheetId
              ? {
                  ...sheet,
                  rowLabels: { ...sheet.rowLabels, [String(y)]: label },
                }
              : sheet,
          ),
        }
      : {}),
    slides: [...book.slides, ...placed],
  };
}

/** Append all source sheets below the active sheet, keeping each grid intact. */
/** A standalone deck holding only row `y` of the active sheet, re-based to
 * row 0 so it can be saved as JSON and appended back as a new row. */
export function extractRowDeck(book: Deck, y: number): Deck {
  const sheet = activeSheet(book);
  const slides = book.slides
    .filter((s) => (s.sheetId ?? "main") === sheet.id && s.y === y)
    .map((s) => ({ ...s, y: 0 }));
  const ids = new Set(slides.map((s) => s.id));
  const rowLabel = sheet.rowLabels?.[String(y)];
  const routes = (book.routes ?? [])
    .map((r) => ({ ...r, slides: r.slides.filter((id) => ids.has(id)) }))
    .filter((r) => r.slides.length);
  return {
    ...book,
    activeSheetId: sheet.id,
    sheets: [
      {
        ...sheet,
        rowLabels: rowLabel ? { "0": rowLabel } : undefined,
        // Row identities are not carried: the append path assigns the
        // target deck's own identity, and a lone remapped identity would
        // collide with the default identities when the file is parsed.
        rowIds: undefined,
        hiddenRows: undefined,
      },
    ],
    slides,
    routes: routes.length ? routes : undefined,
    rowSelections: book.rowSelections?.filter((id) => ids.has(id)),
  };
}
export function appendJsonRows(
  book: Deck,
  imported: Deck,
  sheetId: string,
): Deck {
  const target = sheetList(book).find((s) => s.id === sheetId);
  if (!target) throw new Error("追加先のシートが見つかりません。");
  if (book.slides.length + imported.slides.length > MAX_SLIDES)
    throw new Error(`作品全体で${MAX_SLIDES}ページまでです。`);
  const sourceSheets = sheetList(imported);
  let offset =
    Math.max(
      -1,
      ...book.slides
        .filter((s) => (s.sheetId ?? "main") === sheetId)
        .map((s) => s.y),
    ) + 1;
  const offsets = new Map<string, number>();
  const rowLabels = { ...target.rowLabels };
  const columnLabels = { ...target.columnLabels };
  for (const sheet of sourceSheets) {
    const slides = imported.slides.filter(
      (s) => (s.sheetId ?? "main") === sheet.id,
    );
    if (!slides.length) continue;
    offsets.set(sheet.id, offset);
    const rows = Math.max(...slides.map((s) => s.y)) + 1;
    if (offset + rows > 100) throw new Error("追加後の行数が100行を超えます。");
    for (const [key, value] of Object.entries(sheet.rowLabels ?? {})) {
      const y = Number(key);
      if (y < rows) rowLabels[String(offset + y)] = value;
    }
    for (const [key, value] of Object.entries(sheet.columnLabels ?? {}))
      if (columnLabels[key] === undefined) columnLabels[key] = value;
    offset += rows;
  }
  const copies = copyPages(imported.slides, uid, true);
  const slideIds = new Map(imported.slides.map((s, i) => [s.id, copies[i].id]));
  const slides = copies.map((slide, i) => ({
    ...slide,
    sheetId,
    y: slide.y + offsets.get(imported.slides[i].sheetId ?? "main")!,
  }));
  return {
    ...book,
    sheets: sheetList(book).map((s) =>
      s.id === sheetId ? { ...s, rowLabels, columnLabels } : s,
    ),
    slides: [...book.slides, ...slides],
    ...(imported.rowSelections?.length
      ? {
          rowSelections: [
            ...(book.rowSelections ?? []),
            ...imported.rowSelections
              .map((id) => slideIds.get(id))
              .filter((id): id is string => !!id),
          ],
        }
      : {}),
  };
}

/**
 * Place imported pages into an existing row of a sheet: "replace"
 * swaps the row's current pages for the imported ones, "append"
 * puts them after the row's last page. Used when a student with an
 * assigned row imports a file into their own row; the server-side
 * access check only accepts changes inside that row.
 */
export function placeSlidesInRow(
  book: Deck,
  imported: Slide[],
  sheetId: string,
  y: number,
  mode: "replace" | "append",
): Deck {
  if (!imported.length) throw new Error("読み込むページがありません。");
  const inRow = book.slides.filter(
    (s) => (s.sheetId ?? "main") === sheetId && s.y === y,
  );
  const total =
    book.slides.length - (mode === "replace" ? inRow.length : 0) +
    imported.length;
  if (total > MAX_SLIDES)
    throw new Error(`作品全体で${MAX_SLIDES}ページまでです。`);
  const startX =
    mode === "append" && inRow.length
      ? Math.max(...inRow.map((s) => s.x)) + 1
      : 0;
  if (startX + imported.length - 1 > 99)
    throw new Error("行の後ろに置く場所が足りません。");
  const placed = imported.map((s, i) => {
    const base: Slide = { ...s, x: startX + i, y };
    if (book.sheets) base.sheetId = sheetId;
    else delete base.sheetId;
    return base;
  });
  const kept =
    mode === "replace"
      ? book.slides.filter((s) => !inRow.includes(s))
      : book.slides;
  return { ...book, slides: [...kept, ...placed] };
}
