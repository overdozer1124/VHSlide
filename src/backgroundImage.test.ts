import { describe, expect, it } from "vitest";
import {
  blank,
  defaultBackgroundImage,
  parseDeck,
  serializeDeck,
  slideImageSources,
  type Deck,
} from "./model";
import {
  applyDeckChange,
  createSharedDeck,
  readSharedDeck,
} from "./sharedDeck";
import { imageSources } from "./mediaVisibility";
import {
  embeddedImageSources,
  rewriteImageSources,
  withoutEmbeddedImages,
} from "./imageAdoption";
import { backgroundImageStyle } from "./SlideBackground";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const asset =
  "/api/decks/11111111-1111-4111-8111-111111111111/assets/22222222-2222-4222-8222-222222222222";

function deckWith(backgroundImage: unknown): string {
  const slide = { ...blank(0, 0), id: "p1", backgroundImage };
  return JSON.stringify({ version: 1, title: "背景", slides: [slide] });
}

describe("background image: parseDeck", () => {
  it("keeps a valid background image (data URL and deck asset)", () => {
    for (const src of [png, asset]) {
      const slide = parseDeck(
        deckWith({ src, layout: "tile", opacity: 0.4, tileSize: 200 }),
      ).slides[0];
      expect(slide.backgroundImage).toEqual({
        src,
        layout: "tile",
        opacity: 0.4,
        tileSize: 200,
      });
    }
  });

  it("leaves older files without the item unchanged (colour only)", () => {
    const slide = parseDeck(
      JSON.stringify({
        version: 1,
        title: "旧",
        slides: [{ ...blank(0, 0), id: "p1" }],
      }),
    ).slides[0];
    expect("backgroundImage" in slide).toBe(false);
    expect(slide.background).toBe("#ffffff");
  });

  it("rejects a source outside the image-element rule", () => {
    for (const src of [
      "https://example.com/a.png",
      "javascript:alert(1)",
      'data:image/png;base64,AAA")',
      "data:image/svg+xml;base64,PHN2Zz4=",
      "/api/decks/x/assets/y",
      42,
    ])
      expect(() =>
        parseDeck(deckWith({ src, layout: "cover", opacity: 1 })),
      ).toThrow();
  });

  it("drops the item when the layout is unknown", () => {
    const slide = parseDeck(
      deckWith({ src: png, layout: "stretch", opacity: 1 }),
    ).slides[0];
    expect(slide.backgroundImage).toBeUndefined();
    expect(slide.background).toBe("#ffffff");
  });

  it("clamps opacity to 0–1 and tileSize to 40–480", () => {
    const high = parseDeck(
      deckWith({ src: png, layout: "tile", opacity: 3, tileSize: 9999 }),
    ).slides[0].backgroundImage;
    expect(high?.opacity).toBe(1);
    expect(high?.tileSize).toBe(480);
    const low = parseDeck(
      deckWith({ src: png, layout: "tile", opacity: -2, tileSize: 1 }),
    ).slides[0].backgroundImage;
    expect(low?.opacity).toBe(0);
    expect(low?.tileSize).toBe(40);
  });

  it("drops the item for non-numeric opacity / tileSize, or a non-object", () => {
    expect(
      parseDeck(deckWith({ src: png, layout: "cover", opacity: "1" })).slides[0]
        .backgroundImage,
    ).toBeUndefined();
    expect(
      parseDeck(
        deckWith({ src: png, layout: "tile", opacity: 1, tileSize: "big" }),
      ).slides[0].backgroundImage,
    ).toBeUndefined();
    expect(parseDeck(deckWith("cover")).slides[0].backgroundImage).toBe(
      undefined,
    );
  });

  it("uses the specified defaults for a newly chosen image", () => {
    expect(defaultBackgroundImage(png)).toEqual({
      src: png,
      layout: "cover",
      opacity: 1,
      tileSize: 160,
    });
  });

  it("survives a file save and reload", () => {
    const deck = parseDeck(
      deckWith({ src: png, layout: "contain", opacity: 0.5 }),
    );
    expect(parseDeck(serializeDeck(deck)).slides[0].backgroundImage).toEqual({
      src: png,
      layout: "contain",
      opacity: 0.5,
    });
  });
});

describe("background image: shared document round trip", () => {
  const base = (): Deck => ({
    version: 1,
    title: "背景",
    slides: [{ ...blank(0, 0), id: "p1" }],
  });

  it("stores, changes and clears the background image without loss", () => {
    const before = base();
    const doc = createSharedDeck(before);
    const withImage = structuredClone(before);
    withImage.slides[0].backgroundImage = {
      src: asset,
      layout: "tile",
      opacity: 0.35,
      tileSize: 120,
    };
    applyDeckChange(doc, before, withImage);
    const read = parseDeck(JSON.stringify(readSharedDeck(doc)));
    expect(read.slides[0].backgroundImage).toEqual(
      withImage.slides[0].backgroundImage,
    );

    const changed = structuredClone(withImage);
    changed.slides[0].backgroundImage = {
      ...changed.slides[0].backgroundImage!,
      layout: "cover",
      opacity: 0.8,
    };
    applyDeckChange(doc, withImage, changed);
    expect(readSharedDeck(doc).slides[0].backgroundImage).toEqual(
      changed.slides[0].backgroundImage,
    );

    const cleared = structuredClone(changed);
    cleared.slides[0].backgroundImage = undefined;
    applyDeckChange(doc, changed, cleared);
    expect(readSharedDeck(doc).slides[0].backgroundImage).toBeUndefined();
    expect(readSharedDeck(doc).slides[0].background).toBe("#ffffff");
  });

  it("is carried by a newly created shared deck", () => {
    const deck = base();
    deck.slides[0].backgroundImage = defaultBackgroundImage(asset);
    expect(
      parseDeck(JSON.stringify(readSharedDeck(createSharedDeck(deck)))).slides[0]
        .backgroundImage,
    ).toEqual(defaultBackgroundImage(asset));
  });
});

describe("background image: media references", () => {
  it("counts the background as an image the slide uses", () => {
    const slide = { ...blank(0, 0), backgroundImage: defaultBackgroundImage(asset) };
    expect(slideImageSources(slide)).toEqual([asset]);
    expect(
      imageSources({ version: 1, title: "t", slides: [slide] }).has(asset),
    ).toBe(true);
  });

  it("uploads, strips and rewrites an embedded background on adoption", () => {
    const deck: Deck = {
      version: 1,
      title: "t",
      slides: [{ ...blank(0, 0), backgroundImage: defaultBackgroundImage(png) }],
    };
    expect(embeddedImageSources(deck)).toEqual([png]);
    expect(withoutEmbeddedImages(deck).slides[0].backgroundImage).toBe(
      undefined,
    );
    const rewritten = rewriteImageSources(deck, new Map([[png, asset]]));
    expect(rewritten.dropped).toBe(0);
    expect(rewritten.deck.slides[0].backgroundImage?.src).toBe(asset);
    const failed = rewriteImageSources(deck, new Map());
    expect(failed.dropped).toBe(1);
    expect(failed.deck.slides[0].backgroundImage).toBeUndefined();
  });
});

describe("background image: drawing style", () => {
  it("maps the three layouts to CSS", () => {
    const image = defaultBackgroundImage(png);
    expect(backgroundImageStyle({ ...image, layout: "contain" })).toMatchObject({
      backgroundSize: "contain",
      backgroundRepeat: "no-repeat",
      backgroundPosition: "center",
    });
    expect(backgroundImageStyle(image)).toMatchObject({
      backgroundSize: "cover",
    });
    expect(
      backgroundImageStyle({ ...image, layout: "tile", tileSize: 200 }, 0.5),
    ).toMatchObject({ backgroundRepeat: "repeat", backgroundSize: "100px auto" });
  });

  it("never puts an unchecked source into CSS", () => {
    expect(
      backgroundImageStyle({
        src: 'x") ; background: url("https://evil',
        layout: "cover",
        opacity: 1,
      }),
    ).toBeUndefined();
  });
});
