import type { EditShareView } from "./editSlides";
import type { GalleryCard, ResponseGallery } from "./responseGallery";

/** One shared student slide plus the source slide it belongs to. */
export type ShareEntry = {
  share: EditShareView;
  /** Position of the source slide in the gallery list (0-based). */
  slideIndex: number;
  slideTitle: string;
};

export type SlideShareGroup = {
  slideIndex: number;
  slideTitle: string;
  shares: EditShareView[];
};

export type AuthorShareGroup = {
  authorKey: string;
  /** Set when any share in the group carries a shown name. */
  name?: string;
  entries: ShareEntry[];
};

/** Every gallery's student slides, grouped under their source slide in
 * gallery order — the "by slide" arrangement: one slide's slides tiled
 * together, then the next slide's. Galleries without shares are skipped. */
export function sharesBySlide(
  galleries: ResponseGallery[],
): SlideShareGroup[] {
  const groups: SlideShareGroup[] = [];
  galleries.forEach((gallery, slideIndex) => {
    const shares = gallery.editSlides ?? [];
    if (shares.length)
      groups.push({
        slideIndex,
        slideTitle: gallery.slide.title || "無題",
        shares,
      });
  });
  return groups;
}

/** Every gallery's student slides, grouped by author — the "by author"
 * arrangement: one student's slides in source-slide order. Authors keep
 * first-appearance order; shares by the same author under one slide keep
 * their served order. Grouping uses the opaque authorKey, so it works
 * the same whether or not names are shown. */
export function sharesByAuthor(
  galleries: ResponseGallery[],
): AuthorShareGroup[] {
  const groups: AuthorShareGroup[] = [];
  const byKey = new Map<string, AuthorShareGroup>();
  galleries.forEach((gallery, slideIndex) => {
    const slideTitle = gallery.slide.title || "無題";
    for (const share of gallery.editSlides ?? []) {
      let group = byKey.get(share.authorKey);
      if (!group) {
        group = { authorKey: share.authorKey, entries: [] };
        byKey.set(share.authorKey, group);
        groups.push(group);
      }
      if (!group.name && share.name) group.name = share.name;
      group.entries.push({ share, slideIndex, slideTitle });
    }
  });
  return groups;
}

/** One item in an author's row: an answer card or a shared edited
 * slide, tagged with the source slide it belongs to. */
export type AuthorEntry =
  | {
      kind: "card";
      galleryIndex: number;
      slideTitle: string;
      card: GalleryCard;
    }
  | {
      kind: "share";
      galleryIndex: number;
      slideTitle: string;
      share: EditShareView;
    };

export type GalleryAuthorGroup = {
  key: string;
  /** A shown name for this author, when any gallery shows one. */
  name?: string;
  entries: AuthorEntry[];
};

/** Every gallery's answer cards and shared edited slides, grouped by
 * student — one student's answers in source-slide order (their card
 * before their edited slide on the same slide). Grouping uses the
 * opaque author key the server puts on cards and shares, so it works
 * the same whether or not names are shown; items from older snapshots
 * without a key fall back to grouping by their shown label. */
export function galleryAuthors(
  galleries: ResponseGallery[],
): GalleryAuthorGroup[] {
  const groups: GalleryAuthorGroup[] = [];
  const byKey = new Map<string, GalleryAuthorGroup>();
  const add = (
    key: string,
    name: string | undefined,
    entry: AuthorEntry,
  ) => {
    let group = byKey.get(key);
    if (!group) {
      group = { key, entries: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    if (!group.name && name) group.name = name;
    group.entries.push(entry);
  };
  galleries.forEach((gallery, galleryIndex) => {
    const slideTitle = gallery.slide.title || "無題";
    for (const card of gallery.cards)
      add(card.authorKey ?? `label:${card.name}`, gallery.names ? card.name : undefined, {
        kind: "card",
        galleryIndex,
        slideTitle,
        card,
      });
    for (const share of gallery.editSlides ?? [])
      add(share.authorKey ?? `label:${share.name ?? ""}`, share.name, {
        kind: "share",
        galleryIndex,
        slideTitle,
        share,
      });
  });
  return groups;
}

/** Find a shared student slide by id across every gallery. */
export function findShare(
  galleries: ResponseGallery[],
  shareId: string | undefined,
): EditShareView | undefined {
  if (!shareId) return undefined;
  for (const gallery of galleries)
    for (const share of gallery.editSlides ?? [])
      if (share.id === shareId) return share;
  return undefined;
}
