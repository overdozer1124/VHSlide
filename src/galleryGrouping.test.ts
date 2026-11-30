import { describe, it, expect } from "vitest";
import {
  sharesBySlide,
  sharesByAuthor,
  galleryAuthors,
  findShare,
} from "./galleryGrouping";
import { authorKeyFor } from "./editSlides";
import type { GalleryCard } from "./responseGallery";
import type { ResponseGallery } from "./responseGallery";
import type { EditShareView } from "./editSlides";
import type { Slide } from "./model";

const slide = (id: string, title: string): Slide =>
  ({ id, title, elements: [] }) as unknown as Slide;
const share = (
  id: string,
  authorKey: string,
  name?: string,
): EditShareView => ({
  id,
  authorKey,
  ...(name ? { name } : {}),
  slide: slide(`copy-${id}`, ""),
});
const gallery = (
  id: string,
  title: string,
  editSlides?: EditShareView[],
): ResponseGallery => ({
  slide: slide(id, title),
  cards: [],
  names: false,
  live: false,
  created: 0,
  ...(editSlides ? { editSlides } : {}),
});

const galleries = [
  gallery("s1", "導入", [share("a1", "k-a", "青木"), share("b1", "k-b")]),
  gallery("s2", "まとめ"),
  gallery("s3", "", [share("b3", "k-b"), share("a3", "k-a", "青木")]),
];

describe("sharesBySlide", () => {
  it("groups shares under their source slide in order, skipping empty galleries", () => {
    const groups = sharesBySlide(galleries);
    expect(groups.map((g) => g.slideIndex)).toEqual([0, 2]);
    expect(groups[0].slideTitle).toBe("導入");
    expect(groups[1].slideTitle).toBe("無題");
    expect(groups[0].shares.map((s) => s.id)).toEqual(["a1", "b1"]);
    expect(groups[1].shares.map((s) => s.id)).toEqual(["b3", "a3"]);
  });
  it("is empty when nothing is shared", () => {
    expect(sharesBySlide([gallery("s1", "x")])).toEqual([]);
  });
});

describe("sharesByAuthor", () => {
  it("groups one author's slides in source-slide order, keeping first-appearance author order", () => {
    const groups = sharesByAuthor(galleries);
    expect(groups.map((g) => g.authorKey)).toEqual(["k-a", "k-b"]);
    expect(groups[0].name).toBe("青木");
    expect(groups[0].entries.map((e) => e.share.id)).toEqual(["a1", "a3"]);
    expect(groups[0].entries.map((e) => e.slideIndex)).toEqual([0, 2]);
    expect(groups[1].name).toBeUndefined();
    expect(groups[1].entries.map((e) => e.share.id)).toEqual(["b1", "b3"]);
  });
  it("groups by authorKey even when names are hidden", () => {
    const anon = [
      gallery("s1", "一", [share("x1", "k-x"), share("y1", "k-y")]),
      gallery("s2", "二", [share("x2", "k-x")]),
    ];
    const groups = sharesByAuthor(anon);
    expect(groups).toHaveLength(2);
    expect(groups[0].entries.map((e) => e.share.id)).toEqual(["x1", "x2"]);
    expect(groups[0].entries[1].slideTitle).toBe("二");
  });
});

const card = (
  id: string,
  name: string,
  authorKey?: string,
): GalleryCard => ({
  id,
  name,
  updated: 0,
  ...(authorKey ? { authorKey } : {}),
  worksheets: [],
  surveys: [],
});
const galleryWith = (
  id: string,
  title: string,
  names: boolean,
  cards: GalleryCard[],
  editSlides?: EditShareView[],
): ResponseGallery => ({
  slide: slide(id, title),
  cards,
  names,
  live: false,
  created: 0,
  ...(editSlides ? { editSlides } : {}),
});

describe("galleryAuthors", () => {
  it("groups one student's cards and edited slides across galleries in slide order", () => {
    const mixed = [
      galleryWith(
        "s1",
        "導入",
        false,
        [card("c1", "回答 1", "k-a"), card("c2", "回答 2", "k-b")],
        [share("e1", "k-a")],
      ),
      galleryWith("s2", "まとめ", false, [
        card("c3", "回答 2", "k-b"),
        card("c4", "回答 1", "k-a"),
      ]),
    ];
    const groups = galleryAuthors(mixed);
    expect(groups.map((g) => g.key)).toEqual(["k-a", "k-b"]);
    expect(groups[0].name).toBeUndefined();
    expect(
      groups[0].entries.map((e) =>
        e.kind === "card" ? e.card.id : e.share.id,
      ),
    ).toEqual(["c1", "e1", "c4"]);
    expect(groups[0].entries.map((e) => e.galleryIndex)).toEqual([0, 0, 1]);
    expect(
      groups[1].entries.map((e) => (e.kind === "card" ? e.card.id : "")),
    ).toEqual(["c2", "c3"]);
  });
  it("takes the group name from a gallery that shows names", () => {
    const named = [
      galleryWith("s1", "一", true, [card("c1", "青木", "k-a")]),
      galleryWith("s2", "二", false, [card("c2", "回答 1", "k-a")]),
    ];
    const groups = galleryAuthors(named);
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe("青木");
  });
  it("falls back to the shown label for items without an author key", () => {
    const legacy = [
      galleryWith("s1", "一", true, [card("c1", "青木")]),
      galleryWith("s2", "二", true, [card("c2", "青木")]),
    ];
    const groups = galleryAuthors(legacy);
    expect(groups).toHaveLength(1);
    expect(groups[0].entries).toHaveLength(2);
  });
});

describe("authorKeyFor", () => {
  it("is stable per deck and author, differs across authors and decks, and hides the id", () => {
    expect(authorKeyFor("deck", "user-1")).toBe(authorKeyFor("deck", "user-1"));
    expect(authorKeyFor("deck", "user-1")).not.toBe(
      authorKeyFor("deck", "user-2"),
    );
    expect(authorKeyFor("deck", "user-1")).not.toBe(
      authorKeyFor("other", "user-1"),
    );
    expect(authorKeyFor("deck", "user-1")).not.toContain("user-1");
  });
});

describe("findShare", () => {
  it("finds a share in any gallery", () => {
    expect(findShare(galleries, "a3")?.id).toBe("a3");
    expect(findShare(galleries, "missing")).toBeUndefined();
    expect(findShare(galleries, undefined)).toBeUndefined();
  });
});
