/**
* Turns structured validation errors into (a) a plain list for
* teachers and (b) a fix request the teacher can paste back to the
* AI that produced the spec. The fix request names the error code,
* the location, the actual value, the allowed values, and the
* relevant spec excerpt, and closes with the standing instruction:
* change nothing about the lesson content, fix only the pointed
* spots, and output the whole file again.
*/
import { BLOCK_TYPES, LESSONSPEC_FORMAT, LESSONSPEC_VERSION} from "./types";
import type { LessonError} from "./types";
import { FIELD_KINDS} from "./validate";

export function teacherErrorLines(errors: LessonError[]): string[] {
return errors.map((e) => {
const where = e.slide?? (e.path? `（${e.path}）`: "");
return `${where? `${where}: `: ""}${e.message}`;
});
}

function specExcerpt(errors: LessonError[]): string[] {
const codes = new Set(errors.map((e) => e.code));
const lines: string[] = [];
if (codes.has("NOT_LESSONSPEC") || codes.has("SPEC_PARSE_ERROR") || codes.has("OUTPUT_TRUNCATED"))
lines.push(
`LessonSpecの先頭は必ず次の形にしてください: {"format": "${LESSONSPEC_FORMAT}", "specVersion": ${LESSONSPEC_VERSION}, "title": "...", "worksheet": {...}, "slides": [...]}`,
);
if (codes.has("UNKNOWN_BLOCK_TYPE") || codes.has("UNKNOWN_FIELD_REF") || codes.has("CHECKS_FIELD_KIND"))
lines.push(
`使えるブロック種別は次のとおりです: ${BLOCK_TYPES.join(", ")}。questionブロックは worksheet.fields にある id を field に指定します。checksブロックには checkbox 種類の項目だけを置けます。`,
);
if (codes.has("UNKNOWN_FIELD_KIND") || codes.has("MISSING_WORKSHEET") || codes.has("DUPLICATE_FIELD_ID") || codes.has("SECTION_INCOMPLETE"))
lines.push(
`ワークシート項目の種類は次のとおりです: ${FIELD_KINDS.join(", ")}。項目の id は重複させないでください。section を使う場合は全項目に指定してください。`,
);
if (codes.has("CHART_DATA_INVALID"))
lines.push(
`chartブロックの points は [{"label": "文字列", "value": 数値}] の形で、1件以上必要です。`,
);
if (codes.has("IMAGE_MISSING") || codes.has("IMAGE_TOO_LARGE") || codes.has("IMAGE_BAD_TYPE"))
lines.push(
`画像は PNG／JPEG／WebP／GIF で1枚6MBまでです。ファイルを同梱できない場合は src を書かず、note（内容）と source（出典）だけの「画像の枠」にしてください。`,
);
if (codes.has("ELEMENT_OUT_OF_BOUNDS"))
lines.push(
`スライドの画面は 960x540 です。要素がはみ出す場合は、画像や回答欄を小さくするか、スライドを分けてください。`,
);
return lines;
}

export function buildFixRequest(errors: LessonError[]): string {
const lines: string[] = [
"VHSlideのLessonSpecに問題があり、取り込めませんでした。授業内容は変えず、指摘箇所だけを直して、ファイル全体をもう一度出力してください。",
"",
"",
...errors.map((e, i) => {
const parts = [`${i + 1}. [${e.code}] ${e.message}`];
if (e.path) parts.push(`場所: ${e.path}`);
if (e.actual!== undefined) parts.push(`実際の値: ${e.actual}`);
if (e.expected!== undefined) parts.push(`使える値: ${e.expected}`);
if (e.aiHint) parts.push(`直し方: ${e.aiHint}`);
return parts.join("\n ");
}),
];
const excerpt = specExcerpt(errors);
if (excerpt.length) {
lines.push("", "",...excerpt.map((l) => `- ${l}`));
}
lines.push(
"",
"出力はJSONのみにしてください（説明文やコードフェンスは付けない）。途中で省略せず、ファイル全体を出力してください。",
);
return lines.join("\n");
}
