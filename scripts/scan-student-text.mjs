// Scans the students' screens (design memo §3) for Japanese wording written
// directly in the source instead of going through the wording table
// (src/studentText.ts). Used by src/studentTextScan.test.ts and runnable on
// its own:  node scripts/scan-student-text.mjs [--json]
//
// It reads the TypeScript syntax tree, so comments never count, and it sees
// every string literal, template-literal piece and JSX text — including
// wording assembled at run time, which the phase-1 extraction could miss.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Source files of the students' screens (design memo §3, phase 2 list). */
export const STUDENT_FILES = [
  "src/CloudPanel.tsx",
  "src/ActivitiesPanel.tsx",
  "src/SlideWorksheet.tsx",
  "src/WorksheetDrawing.tsx",
  "src/WorksheetModalLayout.tsx",
  "src/SurveyAnswerForm.tsx",
  "src/SlideSurvey.tsx",
  "src/SlideThinking.tsx",
  "src/ResponseGalleryView.tsx",
  "src/SurveyResultCaption.tsx",
  "src/SurveyResults.tsx",
  "src/SlidePrevAnswer.tsx",
  "src/HostFollowView.tsx",
  "src/useFollowLock.ts",
  "src/SaveState.tsx",
  "src/ResponseField.tsx",
  "src/ResponseFieldLauncher.tsx",
  "src/JoinRequests.tsx",
  "src/guestPages.ts",
  "src/ActivityStatusChip.tsx",
  "src/AssignmentStatus.tsx",
  // Student branches of the form panels opened from the students' tabs
  // (取り組む = worksheet/survey, みんなの回答 = gallery), added in 0.208.0.
  "src/WorksheetPanel.tsx",
  "src/SurveyPanel.tsx",
  "src/ResponseGalleryPanel.tsx",
  // Wording assembled outside the components (0.208.0).
  "src/surveyResults.ts",
  "src/saveState.ts",
];

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]/u;

const squash = (text) => text.replace(/\s+/g, " ").trim();

/** Name of the nearest named function/component/variable around `node`. */
function owner(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (
      (ts.isFunctionDeclaration(n) ||
        ts.isMethodDeclaration(n) ||
        ts.isClassDeclaration(n)) &&
      n.name
    )
      return n.name.getText();
    if (
      ts.isVariableDeclaration(n) &&
      n.initializer &&
      (ts.isArrowFunction(n.initializer) ||
        ts.isFunctionExpression(n.initializer))
    )
      return n.name.getText();
  }
  return "(module)";
}

const A11Y_ATTR = /^(aria-[a-z]+|alt)$/;
const HIDDEN_CLASS = /\b(sr-only|visually-hidden)\b/;

/** Climb from a literal through the expressions that only pass it on
 * (`a ? "x" : "y"`, `"x" + y`, templates, `{…}`) to its consumer. */
function consumer(node) {
  let n = node;
  while (
    n.parent &&
    (ts.isConditionalExpression(n.parent) ||
      ts.isParenthesizedExpression(n.parent) ||
      ts.isBinaryExpression(n.parent) ||
      ts.isTemplateSpan(n.parent) ||
      ts.isTemplateExpression(n.parent) ||
      ts.isAsExpression(n.parent) ||
      ts.isJsxExpression(n.parent))
  )
    n = n.parent;
  return n.parent;
}

/**
 * True when the text is only read out by screen readers and never drawn:
 * the value of an aria-* / alt attribute (also as `"aria-label": …` in a
 * spread object), or JSX text inside a `sr-only` / `visually-hidden`
 * element. Phase 2 kept these as written (they are also the E2E
 * selectors), so the scan reports them as `a11y` instead of as misses.
 */
function readOnlyByScreenReader(node) {
  if (ts.isJsxText(node)) {
    for (let n = node.parent; n; n = n.parent) {
      if (ts.isJsxElement(n)) {
        const cls = n.openingElement.attributes.properties.find(
          (a) => ts.isJsxAttribute(a) && a.name.getText() === "className",
        );
        if (
          cls?.initializer &&
          ts.isStringLiteral(cls.initializer) &&
          HIDDEN_CLASS.test(cls.initializer.text)
        )
          return true;
      }
    }
    return false;
  }
  const at = consumer(node);
  if (at && ts.isJsxAttribute(at)) return A11Y_ATTR.test(at.name.getText());
  if (at && ts.isPropertyAssignment(at))
    return A11Y_ATTR.test(at.name.getText().replace(/^["']|["']$/g, ""));
  return false;
}

/** Every Japanese piece written directly in one file. */
export function scanSource(file, source) {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  const add = (node, text) => {
    const value = squash(text);
    if (!JAPANESE.test(value)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    found.push({
      file,
      line: line + 1,
      text: value,
      owner: owner(node),
      a11y: readOnlyByScreenReader(node),
    });
  };
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      add(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      // One entry per template, slots shown as ${…}.
      add(
        node,
        node.head.text +
          node.templateSpans.map((s) => "${…}" + s.literal.text).join(""),
      );
    } else if (ts.isJsxText(node)) add(node, node.text);
    if (!ts.isTemplateExpression(node)) ts.forEachChild(node, visit);
    else node.templateSpans.forEach((s) => visit(s.expression));
  };
  visit(sf);
  return found;
}

export function scanStudentFiles(files = STUDENT_FILES) {
  return files.flatMap((file) =>
    scanSource(file, readFileSync(join(root, file), "utf8")),
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const found = scanStudentFiles();
  if (process.argv.includes("--json"))
    console.log(JSON.stringify(found, null, 1));
  else
    for (const f of found)
      console.log(
        `${f.file}:${f.line}\t[${f.owner}]${f.a11y ? "\t(a11y)" : ""}\t${f.text}`,
      );
}
