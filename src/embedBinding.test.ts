import { describe, expect, it } from "vitest";
import {
  embedHostName,
  isEmbedPoster,
  normalizeEmbedUrl,
  parseEmbedBinding,
  pauseEmbedCommand,
} from "./embedBinding";
import { copyElements } from "./structureData";

const TINY_JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
import { blank, parseDeck, serializeDeck, type Element } from "./model";

describe("normalizeEmbedUrl", () => {
  it("accepts http/https URLs and normalizes them", () => {
    expect(normalizeEmbedUrl(" https://example.com/app ")).toBe(
      "https://example.com/app",
    );
    expect(normalizeEmbedUrl("http://192.168.0.5:8080/")).toBe(
      "http://192.168.0.5:8080/",
    );
  });

  it("rejects non-web URLs and junk", () => {
    for (const bad of [
      "",
      "example.com",
      "javascript:alert(1)",
      "data:text/html,<p>x</p>",
      "ftp://example.com/",
      `https://example.com/${"a".repeat(2100)}`,
    ])
      expect(() => normalizeEmbedUrl(bad)).toThrow();
  });

  it("converts YouTube watch/share/shorts links to the embed form", () => {
    expect(
      normalizeEmbedUrl("https://www.youtube.com/watch?v=RnaRqQIMjf4"),
    ).toBe("https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1");
    expect(
      normalizeEmbedUrl("https://youtu.be/RnaRqQIMjf4?si=tmKrAzSizU8ZfSjS"),
    ).toBe("https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1");
    expect(normalizeEmbedUrl("https://www.youtube.com/shorts/RnaRqQIMjf4")).toBe(
      "https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1",
    );
    expect(normalizeEmbedUrl("https://m.youtube.com/watch?v=RnaRqQIMjf4")).toBe(
      "https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1",
    );
  });

  it("carries the YouTube start position over as start seconds", () => {
    expect(normalizeEmbedUrl("https://youtu.be/RnaRqQIMjf4?t=1m30s")).toBe(
      "https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1&start=90",
    );
    expect(
      normalizeEmbedUrl("https://www.youtube.com/watch?v=RnaRqQIMjf4&t=45"),
    ).toBe("https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1&start=45");
  });

  it("leaves embed URLs, other sites and unknown YouTube paths untouched", () => {
    expect(
      normalizeEmbedUrl("https://www.youtube.com/embed/RnaRqQIMjf4?rel=0"),
    ).toBe("https://www.youtube.com/embed/RnaRqQIMjf4?rel=0&enablejsapi=1");
    expect(normalizeEmbedUrl("https://www.youtube.com/@somechannel")).toBe(
      "https://www.youtube.com/@somechannel",
    );
    expect(normalizeEmbedUrl("https://youtu.be/too-short")).toBe(
      "https://youtu.be/too-short",
    );
    expect(normalizeEmbedUrl("https://vimeo.com/123456789")).toBe(
      "https://vimeo.com/123456789",
    );
  });
});

describe("parseEmbedBinding", () => {
  it("keeps only the normalized URL", () => {
    expect(parseEmbedBinding({ url: "https://example.com" })).toEqual({
      url: "https://example.com/",
    });
    expect(() => parseEmbedBinding({})).toThrow();
    expect(() => parseEmbedBinding(null)).toThrow();
    expect(embedHostName("https://sub.example.com:8443/x")).toBe(
      "sub.example.com:8443",
    );
  });
});

describe("embed poster (captured thumbnail)", () => {
  it("accepts a small JPEG data URL and rejects anything else", () => {
    expect(
      parseEmbedBinding({ url: "https://example.com", poster: TINY_JPEG }),
    ).toEqual({ url: "https://example.com/", poster: TINY_JPEG });
    expect(isEmbedPoster(TINY_JPEG)).toBe(true);
    for (const bad of [
      "data:image/png;base64,iVBORw0KGgo=",
      "https://example.com/thumb.jpg",
      `data:image/jpeg;base64,${"A".repeat(600_000)}`,
      "data:image/jpeg;base64,not base64!!",
      42,
    ]) {
      expect(isEmbedPoster(bad)).toBe(false);
      expect(() =>
        parseEmbedBinding({ url: "https://example.com", poster: bad }),
      ).toThrow();
    }
  });
});

describe("embed elements in a deck", () => {
  const embedElement = {
    id: "embed-1",
    type: "shape",
    shape: "rounded",
    x: 10,
    y: 10,
    w: 400,
    h: 300,
    fill: "#ffffff",
    stroke: "#587d59",
    color: "#173d38",
    fontSize: 20,
    text: "アプリ：example.com",
    embed: { url: "https://example.com/app" },
  } as unknown as Element;
  const deckWith = (element: Element) => {
    const slide = blank(0, 0);
    slide.elements = [element];
    return { version: 1, title: "授業", slides: [slide] };
  };

  it("survives a serialize/parse round trip", () => {
    const parsed = parseDeck(
      serializeDeck(deckWith(embedElement) as never),
    );
    expect(parsed.slides[0].elements[0].embed).toEqual({
      url: "https://example.com/app",
    });
  });

  it("keeps the captured poster through a round trip", () => {
    const element = {
      ...embedElement,
      embed: { url: "https://example.com/app", poster: TINY_JPEG },
    } as unknown as Element;
    const parsed = parseDeck(
      serializeDeck(deckWith(element) as never),
    );
    expect(parsed.slides[0].elements[0].embed?.poster).toBe(TINY_JPEG);
  });

  it("rejects an element that also carries another binding", () => {
    const element = {
      ...embedElement,
      survey: {
        deckId: "123e4567-e89b-42d3-a456-426614174000",
        surveyId: "123e4567-e89b-42d3-a456-426614174001",
        question: "質問",
        kind: "text",
        options: [],
      },
    } as unknown as Element;
    expect(() =>
      parseDeck(JSON.stringify(deckWith(element))),
    ).toThrow();
  });

  it("rejects a dangerous embed URL inside a deck", () => {
    const element = {
      ...embedElement,
      embed: { url: "javascript:alert(1)" },
    } as unknown as Element;
    expect(() =>
      parseDeck(JSON.stringify(deckWith(element))),
    ).toThrow();
  });
});

describe("app answer links (outputs / declared / keepState)", () => {
  const DECK = "123e4567-e89b-42d3-a456-426614174000";
  const SHEET = "123e4567-e89b-42d3-a456-426614174001";
  const link = { key: "summary", deckId: DECK, worksheetId: SHEET, fieldId: "f1" };
  const decl = { key: "summary", label: "まとめ", type: "text" };
  const base = {
    id: "embed-1",
    type: "shape",
    shape: "rounded",
    x: 10,
    y: 10,
    w: 400,
    h: 300,
    fill: "#ffffff",
    stroke: "#587d59",
    color: "#173d38",
    fontSize: 20,
    text: "アプリ",
  };
  const deckWith = (embed: unknown) => {
    const slide = blank(0, 0);
    slide.elements = [{ ...base, embed } as unknown as Element];
    return JSON.stringify({ version: 1, title: "授業", slides: [slide] });
  };

  it("keeps valid links, declarations and keepState through a round trip", () => {
    const embed = {
      url: "https://example.com/app",
      outputs: [link],
      declared: [decl],
      keepState: true,
    };
    const parsed = parseDeck(deckWith(embed));
    expect(parsed.slides[0].elements[0].embed).toEqual({
      ...embed,
      url: "https://example.com/app",
    });
    expect(
      parseDeck(serializeDeck(parsed)).slides[0].elements[0].embed,
    ).toEqual(parsed.slides[0].elements[0].embed);
  });

  it("ignores malformed links instead of rejecting the work", () => {
    const parsed = parseEmbedBinding({
      url: "https://example.com/app",
      outputs: [
        link,
        { ...link, key: "bad key!" },
        { ...link, key: "x", deckId: "not-a-uuid" },
        { ...link, key: "y", fieldId: "" },
        // a second output into the same field is dropped
        { ...link, key: "other" },
        null,
        "junk",
      ],
      declared: [
        decl,
        { key: "summary", label: "重複", type: "text" },
        { key: "z", label: "x", type: "video" },
        { key: "nolabel", type: "image" },
      ],
      keepState: "yes",
    });
    expect(parsed.outputs).toEqual([link]);
    expect(parsed.declared).toEqual([
      decl,
      { key: "nolabel", label: "nolabel", type: "image" },
    ]);
    expect(parsed.keepState).toBeUndefined();
    for (const junk of [{ a: 1 }, "x", 3, null])
      expect(() =>
        parseDeck(deckWith({ url: "https://example.com/app", outputs: junk, declared: junk })),
      ).not.toThrow();
  });

  it("keeps the declared options and radar shape for new-field creation", () => {
    const parsed = parseEmbedBinding({
      url: "https://example.com/app",
      declared: [
        {
          key: "season",
          label: "好きな季節",
          type: "choice",
          options: ["春", "夏", "秋", "冬", "夏", ""],
        },
        { key: "one", label: "1つだけ", type: "choices", options: ["甲"] },
        {
          key: "rate",
          label: "自己評価",
          type: "numbers",
          axes: ["集中", "協力", "工夫"],
          series: ["自分"],
          min: 1,
          max: 5,
        },
        { key: "bad", label: "範囲が逆", type: "numbers", min: 5, max: 5 },
        { key: "note", label: "メモ", type: "text", options: ["甲", "乙"] },
      ],
    });
    expect(parsed.declared).toEqual([
      {
        key: "season",
        label: "好きな季節",
        type: "choice",
        options: ["春", "夏", "秋", "冬"],
      },
      { key: "one", label: "1つだけ", type: "choices" },
      {
        key: "rate",
        label: "自己評価",
        type: "numbers",
        axes: ["集中", "協力", "工夫"],
        series: ["自分"],
        min: 1,
        max: 5,
      },
      { key: "bad", label: "範囲が逆", type: "numbers" },
      { key: "note", label: "メモ", type: "text" },
    ]);
  });

  it("caps the number of declarations and links", () => {
    const parsed = parseEmbedBinding({
      url: "https://example.com/app",
      declared: Array.from({ length: 30 }, (_, i) => ({
        key: `k${i}`,
        label: `出力${i}`,
        type: "text",
      })),
      outputs: Array.from({ length: 40 }, (_, i) => ({
        ...link,
        key: `k${i}`,
        fieldId: `f${i}`,
      })),
    });
    expect(parsed.declared).toHaveLength(10);
    expect(parsed.outputs).toHaveLength(20);
  });

  it("an older VHSlide that only reads url/poster still opens a new work", () => {
    // The 0.181.0 parser, verbatim in behaviour: takes url and poster only.
    const oldParse = (value: { url: string; poster?: string }) => ({
      url: normalizeEmbedUrl(value.url),
      ...(value.poster !== undefined ? { poster: value.poster } : {}),
    });
    expect(
      oldParse({
        url: "https://example.com/app",
        outputs: [link],
        declared: [decl],
        keepState: true,
      } as never),
    ).toEqual({ url: "https://example.com/app" });
  });

  it("drops links from a copy but keeps them for an import", () => {
    const element = {
      ...base,
      embed: { url: "https://example.com/app", outputs: [link], declared: [decl] },
    } as unknown as Element;
    const [copy] = copyElements([element], [element.id], () => "new-id");
    expect(copy.embed).toEqual({
      url: "https://example.com/app",
      declared: [decl],
    });
    expect(element.embed?.outputs).toEqual([link]);
    const [kept] = copyElements(
      [element],
      [element.id],
      () => "new-id",
      new Map(),
      true,
    );
    expect(kept.embed?.outputs).toEqual([link]);
  });
});

describe("pauseEmbedCommand", () => {
  it("builds a YouTube pause command from any YouTube link form", () => {
    for (const raw of [
      "https://www.youtube.com/watch?v=RnaRqQIMjf4",
      "https://youtu.be/RnaRqQIMjf4",
      "https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1",
    ]) {
      const command = pauseEmbedCommand(raw);
      expect(command?.origin).toBe("https://www.youtube.com");
      expect(JSON.parse(command!.message)).toEqual({
        event: "command",
        func: "pauseVideo",
        args: "",
      });
    }
  });

  it("builds a Vimeo pause command and ignores other embeds", () => {
    const vimeo = pauseEmbedCommand("https://player.vimeo.com/video/12345");
    expect(vimeo?.origin).toBe("https://player.vimeo.com");
    expect(JSON.parse(vimeo!.message)).toEqual({ method: "pause" });
    expect(pauseEmbedCommand("https://example.com/app")).toBeNull();
    expect(pauseEmbedCommand("not a url")).toBeNull();
  });
});
