import { blank, MAX_SLIDES } from "./model.ts";
import type { Deck } from "./model.ts";
import type { EditAccess } from "./permissions.ts";
import { assertDeckAccess } from "./permissions.ts";
import type { DisplayMode } from "./displayMode.ts";
import { studentText } from "./studentText.ts";
/** Insert within a single assigned row; global axes and other rows stay intact. */
export function addGuestPage(
  book: Deck,
  access: EditAccess,
  sheetId: string,
  x: number,
  y: number,
  id?: string,
  mode: DisplayMode = "normal",
): Deck {
  const policy = book.guestPageCreation ?? "append";
  if (policy === "none")
    throw new Error(studentText(mode, "pages.addNotAllowed"));
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x > 99 ||
    y > 99
  )
    throw new Error(studentText(mode, "pages.gridLimit"));
  if (book.slides.length >= MAX_SLIDES)
    throw new Error(studentText(mode, "pages.pageLimit", { max: MAX_SLIDES }));
  const row = book.slides.filter(
    (s) => (s.sheetId ?? "main") === sheetId && s.y === y,
  );
  const last = Math.max(-1, ...row.map((s) => s.x));
  if (policy === "append" && x <= last)
    throw new Error(studentText(mode, "pages.appendOnly"));
  const shifted = policy === "insert" ? row.filter((s) => s.x >= x) : [];
  if (shifted.some((s) => s.x >= 99))
    throw new Error(studentText(mode, "pages.gridLimit"));
  const ids = new Set(shifted.map((s) => s.id));
  const page = { ...blank(x, y), sheetId, ...(id ? { id } : {}) };
  const next = {
    ...book,
    slides: [
      ...book.slides.map((s) => (ids.has(s.id) ? { ...s, x: s.x + 1 } : s)),
      page,
    ],
  };
  assertDeckAccess(book, next, access, false);
  return next;
}
