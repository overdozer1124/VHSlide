import { describe, expect, it } from "vitest";
import {
  STUDENT_FILES,
  scanSource,
  scanStudentFiles,
} from "../scripts/scan-student-text.mjs";
import { SCAN_EXCLUSIONS, SCAN_REASONS } from "./studentTextScanExclusions";

// Easy display mode phase 3 (0.208.0): wording on the students' screens
// goes through src/studentText.ts. This test keeps it that way: a new
// Japanese wording written directly in a student screen file fails here
// until it is moved into the wording table (with `easy`) or listed with a
// reason in src/studentTextScanExclusions.ts.
const key = (file: string, text: string) => `${file}\u0000${text}`;
const hits = scanStudentFiles();
const excluded = new Map(
  SCAN_EXCLUSIONS.map(([file, text, reason]) => [key(file, text), reason]),
);

describe("direct wording on the students' screens", () => {
  it("scans every student screen file", () => {
    expect(STUDENT_FILES.length).toBeGreaterThanOrEqual(26);
    const scanned = new Set(hits.map((h) => h.file));
    // Files that still hold teacher-only or screen-reader wording.
    for (const file of [
      "src/CloudPanel.tsx",
      "src/SlideThinking.tsx",
      "src/WorksheetPanel.tsx",
    ])
      expect(scanned.has(file), file).toBe(true);
  });

  it("finds no direct wording outside the wording table and the reasoned exclusions", () => {
    const misses = hits
      .filter((h) => !h.a11y && !excluded.has(key(h.file, h.text)))
      .map((h) => `${h.file}:${h.line} ${h.text}`);
    expect(
      misses,
      "生徒の画面に直書きの文言があります。src/studentText.ts へ移して easy を付けるか、先生側などの理由があれば src/studentTextScanExclusions.ts に理由つきで追加してください。",
    ).toEqual([]);
  });

  it("keeps the exclusion list free of stale entries and unknown reasons", () => {
    // Screen-reader-only wording is exempt by rule, so an entry must match
    // wording that is actually drawn.
    const drawn = new Set(
      hits.filter((h) => !h.a11y).map((h) => key(h.file, h.text)),
    );
    const stale = SCAN_EXCLUSIONS.filter(
      ([file, text]) => !drawn.has(key(file, text)),
    ).map(([file, text]) => `${file} ${text}`);
    expect(stale, "ソースから消えた除外は削除してください").toEqual([]);
    expect(excluded.size, "除外の重複").toBe(SCAN_EXCLUSIONS.length);
    for (const [, , reason] of SCAN_EXCLUSIONS)
      expect(Object.keys(SCAN_REASONS)).toContain(reason);
  });
});

describe("the scanner", () => {
  const scan = (source: string) =>
    scanSource("src/Sample.tsx", source).map((h) => [h.text, h.a11y]);

  it("sees JSX text, string literals and assembled templates, not comments", () => {
    expect(
      scan(`
        // 注釈は数えない
        const a = "直書き";
        const b = \`\${n}人が回答\`;
        export const C = () => <p>こんにちは {a}</p>;
      `),
    ).toEqual([
      ["直書き", false],
      ["${…}人が回答", false],
      ["こんにちは", false],
    ]);
  });

  it("marks wording only read out by screen readers", () => {
    expect(
      scan(`
        export const C = (p: { on: boolean }) => (
          <div aria-label={p.on ? "読み上げA" : "読み上げB"} title="ヒント">
            <img alt={\`\${p.on}の画像\`} />
            <span className="visually-hidden">隠し説明</span>
            <legend className="sr-only">あなたの回答</legend>
            <b {...{ "aria-label": "広げた属性" }}>見える文字</b>
          </div>
        );
      `),
    ).toEqual([
      ["読み上げA", true],
      ["読み上げB", true],
      ["ヒント", false],
      ["${…}の画像", true],
      ["隠し説明", true],
      ["あなたの回答", true],
      ["広げた属性", true],
      ["見える文字", false],
    ]);
  });

  it("ignores text without Japanese", () => {
    expect(scan(`const a = "OK"; const b = " / ";`)).toEqual([]);
  });
});
