import { describe, expect, it } from "vitest";
import {
  STUDENT_TEXT,
  fillText,
  keysWithoutEasy,
  studentText,
} from "./studentText";
import type { StudentTextEntry, StudentTextKey } from "./studentText";
import {
  effectiveDisplayMode,
  environmentDisplayMode,
  parseDisplayMode,
} from "./displayMode";
import { parseDeck, serializeDeck } from "./model";
import type { Deck } from "./model";
import {
  applyDeckChange,
  createSharedDeck,
  readSharedDeck,
} from "./sharedDeck";
import { AccessError, assertDeckAccess, defaultAccess } from "./permissions";
import { addGuestPage } from "./guestPages";
import { activityStatusLabel } from "./ActivityStatusChip";

const entries = Object.entries(STUDENT_TEXT) as [
  StudentTextKey,
  StudentTextEntry,
][];
const slots = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("student wording table", () => {
  it("gives every key a non-empty normal wording", () => {
    expect(entries.length).toBeGreaterThan(200);
    for (const [key, entry] of entries) {
      expect(typeof entry.normal, key).toBe("string");
      expect(entry.normal.length, key).toBeGreaterThan(0);
    }
  });

  it("keeps the same value slots in both wordings and no empty easy", () => {
    for (const [key, entry] of entries) {
      if (entry.easy === undefined) continue;
      expect(entry.easy.length, key).toBeGreaterThan(0);
      expect(slots(entry.easy), key).toEqual(slots(entry.normal));
      expect(entry.easy, key).not.toBe(entry.normal);
    }
  });

  it("keeps the normal wording identical to the wording used before 0.207.0", () => {
    // Spot checks across the migrated screens: normal must never be rephrased.
    expect(studentText("normal", "join.pendingTitle")).toBe(
      "ホストの承認を待っています",
    );
    expect(studentText("normal", "cloud.accessNone")).toBe(
      "現在は閲覧のみです。編集の権限はホストが設定します。",
    );
    expect(studentText("normal", "save.unsaved", { error: "接続エラー" })).toBe(
      "未保存：接続エラー",
    );
    expect(studentText("normal", "answer.openNote")).toBe(
      " 受付が終わるまでは直せます。",
    );
    expect(studentText("normal", "follow.presenterNow", { name: "山田" })).toBe(
      "山田さんが発表中",
    );
    expect(studentText("normal", "gallery.answerCount", { n: 3 })).toBe(
      "3人の回答",
    );
    expect(
      studentText("normal", "thinking.heading", { title: "心情曲線" }),
    ).toBe("思考ツール · 心情曲線");
  });

  it("switches the wording by mode", () => {
    expect(studentText("normal", "cloud.backToLocal")).toBe("端末の作品へ戻る");
    expect(studentText("easy", "cloud.backToLocal")).toBe(
      "このタブレットの さくひんへ もどる",
    );
    expect(studentText("easy", "cloud.accessNone")).toBe(
      "いまは 見るだけです。かきかえられるかは せんせいが きめます。",
    );
    expect(studentText("easy", "follow.presenterNow", { name: "山田" })).toBe(
      "山田さんが はっぴょうしています",
    );
  });

  it("falls back to the normal wording when a key has no easy wording", () => {
    const missing = keysWithoutEasy();
    expect(missing).toContain("draw.pen");
    for (const key of missing)
      expect(studentText("easy", key)).toBe(studentText("normal", key));
    // A key with easy wording is not reported as missing.
    expect(missing).not.toContain("cloud.backToLocal");
  });

  it("fills value slots and leaves unknown slots as written", () => {
    expect(fillText("{a}と{b}", { a: 1 })).toBe("1と{b}");
    expect(fillText("そのまま")).toBe("そのまま");
  });

  it("writes easy wording with kanji up to the 3rd grade (proper nouns aside)", () => {
    // Kanji confirmed as 1st–3rd grade (学年別漢字配当表). Add a kanji
    // here only after checking its grade; 加・賀 are the city name.
    const allowed = new Set(
      "一下中人先入円出列前同名回場大字学小市当手持数文新日書本校気点生画絵考行見面加賀",
    );
    for (const [key, entry] of entries)
      for (const c of entry.easy ?? "")
        if (/\p{Script=Han}/u.test(c))
          expect(allowed.has(c), `${key}: ${c}`).toBe(true);
  });
});

describe("display mode setting", () => {
  it("parses only the two modes and defaults an environment to normal", () => {
    expect(parseDisplayMode("easy")).toBe("easy");
    expect(parseDisplayMode("normal")).toBe("normal");
    expect(parseDisplayMode("EASY")).toBeUndefined();
    expect(environmentDisplayMode(undefined)).toBe("normal");
    expect(environmentDisplayMode("")).toBe("normal");
    expect(environmentDisplayMode(" easy ")).toBe("easy");
    expect(environmentDisplayMode("kids")).toBe("normal");
  });

  it("applies the work's mode to guests, keeps hosts normal and uses the environment outside a work", () => {
    const base = { inWork: true, host: false, environment: "normal" as const };
    expect(effectiveDisplayMode({ ...base, workMode: "easy" })).toBe("easy");
    expect(
      effectiveDisplayMode({
        ...base,
        workMode: "normal",
        environment: "easy",
      }),
    ).toBe("normal");
    expect(effectiveDisplayMode({ ...base, environment: "easy" })).toBe("easy");
    expect(
      effectiveDisplayMode({ ...base, host: true, workMode: "easy" }),
    ).toBe("normal");
    expect(
      effectiveDisplayMode({ inWork: false, host: true, environment: "easy" }),
    ).toBe("easy");
    expect(
      effectiveDisplayMode({
        inWork: false,
        host: false,
        environment: "normal",
      }),
    ).toBe("normal");
  });

  const deck = (): Deck => ({
    version: 1,
    title: "授業",
    slides: [
      { id: "a", x: 0, y: 0, title: "1", background: "#ffffff", elements: [] },
    ],
  });

  it("stores the mode in the work data and rejects unknown values", () => {
    const easy = parseDeck(serializeDeck({ ...deck(), displayMode: "easy" }));
    expect(easy.displayMode).toBe("easy");
    expect(parseDeck(serializeDeck(deck())).displayMode).toBeUndefined();
    expect(() =>
      parseDeck(JSON.stringify({ ...deck(), displayMode: "kids" })),
    ).toThrow();
  });

  it("carries the mode through the shared document both ways", () => {
    const doc = createSharedDeck({ ...deck(), displayMode: "easy" });
    expect(readSharedDeck(doc).displayMode).toBe("easy");
    const before = readSharedDeck(doc);
    applyDeckChange(doc, before, { ...before, displayMode: "normal" });
    expect(readSharedDeck(doc).displayMode).toBe("normal");
    const now = readSharedDeck(doc);
    applyDeckChange(doc, now, { ...now, displayMode: undefined });
    expect(readSharedDeck(doc).displayMode).toBeUndefined();
    expect(doc.getMap("settings").has("displayMode")).toBe(false);
  });

  it("lets only the host change the mode", () => {
    const before = deck(),
      after = { ...before, displayMode: "easy" as const },
      all = { ...defaultAccess(), mode: "all" as const };
    expect(() => assertDeckAccess(before, after, all, true)).not.toThrow();
    expect(() => assertDeckAccess(before, after, all, false)).toThrow(
      AccessError,
    );
  });

  it("words guest page errors and status chips by mode", () => {
    const book = {
      ...deck(),
      restrictGuests: true,
      guestPageCreation: "none" as const,
    };
    const access = { ...defaultAccess(), mode: "all" as const };
    expect(() => addGuestPage(book, access, "main", 1, 0)).toThrow(
      "ホストがページの追加を許可していません。",
    );
    expect(() =>
      addGuestPage(book, access, "main", 1, 0, undefined, "easy"),
    ).toThrow("せんせいが、ページを ふやせないように しています。");
    expect(activityStatusLabel("draft", true)).toBe("まだ始まっていません");
    expect(activityStatusLabel("draft", true, "easy")).toBe(
      "まだ はじまっていません",
    );
    expect(activityStatusLabel("draft", false, "easy")).toBe("下書き");
    expect(activityStatusLabel("open", true, "easy")).toBe("うけつけ中");
  });
});
