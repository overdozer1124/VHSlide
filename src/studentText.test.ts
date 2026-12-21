import { describe, expect, it } from "vitest";
import {
  EASY_NOT_NEEDED,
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
import type { Deck, Element } from "./model";
import { describeSaveState } from "./saveState";
import { resolveSurveyResult } from "./surveyResults";
import type { SurveyResultData } from "./surveyResults";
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

  it("requires easy wording on every key except the reasoned exceptions", () => {
    // A new key without easy fails here: write its easy wording (design
    // memo §7), or — only if the normal wording is already plain — add it
    // to EASY_NOT_NEEDED in src/studentText.ts with the reason.
    const exempt = Object.keys(EASY_NOT_NEEDED).sort();
    expect(
      keysWithoutEasy().filter((key) => !(key in EASY_NOT_NEEDED)),
      "easy 文案が欠けています",
    ).toEqual([]);
    // No stale exception: a listed key really has no easy wording.
    expect([...keysWithoutEasy()].sort()).toEqual(exempt);
    for (const [key, reason] of Object.entries(EASY_NOT_NEEDED)) {
      expect(key in STUDENT_TEXT, key).toBe(true);
      expect(reason?.length, key).toBeGreaterThan(0);
    }
  });

  it("keeps the normal wording of the 0.208.0 keys identical to the screens", () => {
    expect(studentText("normal", "save.cloudSaved")).toBe(
      "クラウドに保存済み（自動保存）",
    );
    expect(studentText("normal", "save.notesRetry", { n: 2 })).toBe(
      "付箋2件を再試行",
    );
    expect(studentText("normal", "presence.members", { n: 5 })).toBe(
      "5人が参加中",
    );
    expect(studentText("normal", "survey.answered")).toBe(" · 回答済み");
    expect(studentText("normal", "gallery.sharedCount", { n: 3 })).toBe(
      "3枚の回答スライドが共有されています。",
    );
    expect(studentText("normal", "cloud.backup")).toBe("バックアップと復元");
  });

  it("fills value slots and leaves unknown slots as written", () => {
    expect(fillText("{a}と{b}", { a: 1 })).toBe("1と{b}");
    expect(fillText("そのまま")).toBe("そのまま");
  });

  it("writes easy wording with kanji up to the 3rd grade (proper nouns aside)", () => {
    // Kanji confirmed as 1st–3rd grade (学年別漢字配当表). Add a kanji
    // here only after checking its grade; 加・賀 are the city name.
    // 色 (2nd grade) was added in 0.208.0 for thinking.noColor.
    const allowed = new Set(
      "一下中人先入円出列前同名回場大字学小市当手持数文新日書本校気点生画絵考行見面加賀色",
    );
    // A key in EASY_NOT_NEEDED shows its normal wording in the easy mode,
    // so that wording must meet the same limit.
    for (const [key, entry] of entries)
      for (const c of entry.easy ??
        (key in EASY_NOT_NEEDED ? entry.normal : ""))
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
  });

  it("lets the host follow the students' mode only when teacherFollowsEasy is on (0.210.0)", () => {
    const host = { inWork: true, host: true, environment: "normal" as const };
    expect(
      effectiveDisplayMode({
        ...host,
        workMode: "easy",
        teacherFollowsEasy: true,
      }),
    ).toBe("easy");
    expect(
      effectiveDisplayMode({
        ...host,
        workMode: "easy",
        teacherFollowsEasy: false,
      }),
    ).toBe("normal");
    expect(
      effectiveDisplayMode({
        ...host,
        workMode: "normal",
        teacherFollowsEasy: true,
      }),
    ).toBe("normal");
    expect(
      effectiveDisplayMode({
        ...host,
        environment: "easy",
        teacherFollowsEasy: true,
      }),
    ).toBe("easy");
    // Guests are unaffected by the flag.
    expect(
      effectiveDisplayMode({
        inWork: true,
        host: false,
        environment: "normal",
        workMode: "normal",
        teacherFollowsEasy: true,
      }),
    ).toBe("normal");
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

  it("words the header save state and the live survey caption by mode", () => {
    const snap = {
      document: "saved" as const,
      notesSaving: 0,
      notesFailed: 1,
      notesDirty: 0,
    };
    expect(describeSaveState(snap).label).toBe(
      "本文は保存済み（自動保存）・付箋1件を再試行",
    );
    expect(describeSaveState(snap, "easy").label).toBe(
      "なかみは ほぞんしました（じどうで ほぞん）・ふせん 1まいを もう一回 ほぞんします",
    );
    expect(describeSaveState(snap, "easy").severity).toBe("error");
    const deckId = "11111111-1111-4111-8111-111111111111",
      surveyId = "22222222-2222-4222-8222-222222222222";
    const caption = {
      id: "c",
      type: "text",
      x: 0,
      y: 0,
      w: 100,
      h: 20,
      text: "",
      surveyResult: { deckId, surveyId, part: "caption" },
    } as unknown as Element;
    const data = {
      deckId,
      enabled: true,
      surveys: [
        {
          id: surveyId,
          kind: "multiple",
          options: ["a", "b"],
          chartSummary: { count: 4, counts: [3, 2] },
        },
      ],
    } as unknown as SurveyResultData;
    expect(resolveSurveyResult(caption, data).text).toBe(
      "4人が回答・複数選択（各項目の件数） ／ アンケートと自動連動",
    );
    expect(resolveSurveyResult(caption, data, "easy").text).toBe(
      "4人が こたえました・いくつでも えらぶ（それぞれの 数） ／ アンケートと いっしょに かわります",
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
