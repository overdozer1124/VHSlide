/**
 * Structural validation of a LessonSpec, before any building.
 * Returns structured errors (never throws for spec problems) so the
 * import entry can show teachers a plain list and build an AI fix
 * request. Build-time problems (layout overflow, checks misuse) are
 * reported by build.ts in the same shape.
 */
import { BLOCK_TYPES, LESSONSPEC_FORMAT, LESSONSPEC_VERSION } from "./types";
import type { LessonError, RawLessonSpec } from "./types";
import type { WorksheetField } from "../worksheets";

export const FIELD_KINDS = [
  "text",
  "checkbox",
  "single",
  "multiple",
  "radar",
  "drawing",
  "free",
  "order",
] as const satisfies readonly WorksheetField["kind"][];

export const MAX_SLIDES = 100;
export const MAX_IMAGE_BYTES = 6_000_000;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export type ValidateOptions = {
  /** Asset names available to image blocks (package contents or the
   * caller's map). When omitted, image references are not checked. */
  assets?: ReadonlySet<string>;
  /** In a package, a referenced-but-absent image is an error. For a
   * bare spec it becomes a frame instead (warning, not error). */
  missingImageIsError?: boolean;
};

export type Validation = {
  errors: LessonError[];
  warnings: string[];
};

export function validateSpec(
  raw: unknown,
  options: ValidateOptions = {},
): Validation {
  const errors: LessonError[] = [];
  const warnings: string[] = [];
  if (!isRecord(raw)) {
    errors.push({
      code: "NOT_LESSONSPEC",
      path: "",
      message:
        "LessonSpecの形になっていません。先頭に format と specVersion の目印が必要です。",
      expected: `{"format": "${LESSONSPEC_FORMAT}", "specVersion": ${LESSONSPEC_VERSION}, ...}`,
      aiHint: `The top level must be a LessonSpec object starting with "format": "${LESSONSPEC_FORMAT}" and "specVersion": ${LESSONSPEC_VERSION}.`,
    });
    return { errors, warnings };
  }
  const spec = raw as RawLessonSpec & Record<string, unknown>;
  if (spec.format !== LESSONSPEC_FORMAT || spec.specVersion !== LESSONSPEC_VERSION) {
    errors.push({
      code: "NOT_LESSONSPEC",
      path: "format",
      message:
        "LessonSpecの目印（format／specVersion）が無いか、対応していない版です。",
      expected: `format: "${LESSONSPEC_FORMAT}", specVersion: ${LESSONSPEC_VERSION}`,
      actual: `format: ${JSON.stringify(spec.format)}, specVersion: ${JSON.stringify(spec.specVersion)}`,
      aiHint: `Set "format": "${LESSONSPEC_FORMAT}" and "specVersion": ${LESSONSPEC_VERSION} at the top level. Do not invent other marker values.`,
    });
    return { errors, warnings };
  }
  if (typeof spec.title !== "string" || !spec.title.trim())
    errors.push({
      code: "TITLE_MISSING",
      path: "title",
      message: "教材のタイトル（title）がありません。",
      aiHint: 'Add a non-empty string "title" at the top level.',
    });

  // --- worksheet ---
  const worksheet = spec.worksheet;
  if (!isRecord(worksheet) || !Array.isArray(worksheet.fields) || worksheet.fields.length === 0) {
    errors.push({
      code: "MISSING_WORKSHEET",
      path: "worksheet",
      message: "ワークシートの定義（worksheet.fields）がありません。",
      aiHint:
        'Add "worksheet": {"title": string, "fields": [{"id": string, "label": string, "kind": ...}]} with at least one field.',
    });
  }
  const fieldIds = new Set<string>();
  if (isRecord(worksheet) && Array.isArray(worksheet.fields)) {
    worksheet.fields.forEach((field, i) => {
      const path = `worksheet.fields[${i}]`;
      if (!isRecord(field) || typeof field.id !== "string" || !field.id) {
        errors.push({
          code: "MISSING_WORKSHEET",
          path,
          message: `ワークシートの項目${i + 1}に id がありません。`,
          aiHint: `Field at ${path} needs a unique string "id".`,
        });
        return;
      }
      if (fieldIds.has(field.id))
        errors.push({
          code: "DUPLICATE_FIELD_ID",
          path,
          message: `ワークシートの項目 id「${field.id}」が重複しています。`,
          actual: field.id,
          aiHint: `Field id "${field.id}" is used more than once. Give every field a unique id.`,
        });
      fieldIds.add(field.id);
      if (
        field.kind !== undefined &&
        !(FIELD_KINDS as readonly string[]).includes(field.kind as string)
      )
        errors.push({
          code: "UNKNOWN_FIELD_KIND",
          path: `${path}.kind`,
          message: `項目「${field.id}」の種類「${String(field.kind)}」は使えません。`,
          expected: FIELD_KINDS.join(" / "),
          actual: String(field.kind),
          aiHint: `Field "${field.id}" has kind ${JSON.stringify(field.kind)}. Allowed kinds: ${FIELD_KINDS.join(", ")}.`,
        });
      if (typeof field.label !== "string" || !field.label)
        errors.push({
          code: "MISSING_WORKSHEET",
          path: `${path}.label`,
          message: `項目「${field.id}」にラベル（label）がありません。`,
          aiHint: `Field "${field.id}" needs a non-empty "label".`,
        });
    });
    const withSection = worksheet.fields.filter(
      (f) => isRecord(f) && typeof f.section === "string" && f.section,
    );
    if (withSection.length > 0 && withSection.length < worksheet.fields.length) {
      const missing = worksheet.fields
        .filter((f) => !(isRecord(f) && typeof f.section === "string" && f.section))
        .map((f) => (isRecord(f) ? String(f.id) : "?"));
      errors.push({
        code: "SECTION_INCOMPLETE",
        path: "worksheet.fields",
        message: `セクションを使う場合、全項目にセクションが必要です。未指定: ${missing.join(", ")}`,
        actual: missing.join(", "),
        aiHint: `Some fields have a "section" and others do not. Either give every field a section or remove sections entirely. Missing: ${missing.join(", ")}.`,
      });
    }
  }

  // --- slides ---
  if (!Array.isArray(spec.slides) || spec.slides.length === 0) {
    errors.push({
      code: "SLIDES_MISSING",
      path: "slides",
      message: "スライド（slides）がありません。",
      aiHint: 'Add a non-empty "slides" array.',
    });
    return { errors, warnings };
  }
  if (spec.slides.length > MAX_SLIDES)
    errors.push({
      code: "TOO_MANY_SLIDES",
      path: "slides",
      message: `スライドは${MAX_SLIDES}枚までです（${spec.slides.length}枚あります）。`,
      actual: String(spec.slides.length),
      aiHint: `The spec has ${spec.slides.length} slides; the limit is ${MAX_SLIDES}.`,
    });
  spec.slides.forEach((slide, si) => {
    const slidePath = `slides[${si}]`;
    const slideName = isRecord(slide) && typeof slide.title === "string"
      ? `スライド${si + 1}「${slide.title}」`
      : `スライド${si + 1}`;
    if (!isRecord(slide) || !Array.isArray(slide.blocks)) {
      errors.push({
        code: "UNKNOWN_BLOCK_TYPE",
        path: slidePath,
        slide: slideName,
        message: `${slideName}の形が正しくありません（blocks が必要です）。`,
        aiHint: `Slide ${si} must be an object with a "blocks" array.`,
      });
      return;
    }
    slide.blocks.forEach((block, bi) => {
      const path = `${slidePath}.blocks[${bi}]`;
      const where = `${slideName}の${bi + 1}番目`;
      if (!isRecord(block) || typeof block.type !== "string") {
        errors.push({
          code: "UNKNOWN_BLOCK_TYPE",
          path,
          slide: slideName,
          message: `${where}のブロックに type がありません。`,
          expected: BLOCK_TYPES.join(" / "),
          aiHint: `Block at ${path} needs a "type". Allowed types: ${BLOCK_TYPES.join(", ")}.`,
        });
        return;
      }
      if (!(BLOCK_TYPES as readonly string[]).includes(block.type)) {
        errors.push({
          code: "UNKNOWN_BLOCK_TYPE",
          path,
          slide: slideName,
          message: `${where}のブロック種別「${block.type}」は使えません。`,
          expected: BLOCK_TYPES.join(" / "),
          actual: block.type,
          aiHint: `Block type ${JSON.stringify(block.type)} at ${path} is not allowed. Allowed types: ${BLOCK_TYPES.join(", ")}. Do not substitute a similar type silently; restructure the content with allowed types.`,
        });
        return;
      }
      if (block.type === "question") {
        if (typeof block.field !== "string" || !fieldIds.has(block.field))
          errors.push({
            code: "UNKNOWN_FIELD_REF",
            path: `${path}.field`,
            slide: slideName,
            message: `${where}が、存在しない項目「${String(block.field)}」を参照しています。`,
            actual: String(block.field),
            expected: [...fieldIds].join(" / "),
            aiHint: `Question block at ${path} references field ${JSON.stringify(block.field)}, which is not defined in worksheet.fields. Defined ids: ${[...fieldIds].join(", ")}.`,
          });
      }
      if (block.type === "checks" && Array.isArray(block.fields)) {
        for (const id of block.fields)
          if (typeof id !== "string" || !fieldIds.has(id))
            errors.push({
              code: "UNKNOWN_FIELD_REF",
              path: `${path}.fields`,
              slide: slideName,
              message: `${where}が、存在しない項目「${String(id)}」を参照しています。`,
              actual: String(id),
              expected: [...fieldIds].join(" / "),
              aiHint: `Checks block at ${path} references field ${JSON.stringify(id)}, which is not defined. Defined ids: ${[...fieldIds].join(", ")}.`,
            });
      }
      if (block.type === "chart") {
        const points = block.points;
        if (
          !Array.isArray(points) ||
          points.length === 0 ||
          points.some(
            (p) =>
              !isRecord(p) ||
              typeof p.label !== "string" ||
              typeof p.value !== "number" ||
              !Number.isFinite(p.value),
          )
        )
          errors.push({
            code: "CHART_DATA_INVALID",
            path: `${path}.points`,
            slide: slideName,
            message: `${where}のグラフのデータが正しくありません（label と数値の value が必要です）。`,
            aiHint: `Chart at ${path} needs points: [{label: string, value: finite number}] with at least one point.`,
          });
      }
      if (block.type === "image") {
        const name =
          typeof block.src === "string"
            ? block.src
            : typeof block.path === "string"
              ? block.path
              : undefined;
        if (
          name !== undefined &&
          options.assets &&
          !options.assets.has(name) &&
          !options.assets.has(name.split("/").pop() ?? name)
        ) {
          if (options.missingImageIsError)
            errors.push({
              code: "IMAGE_MISSING",
              path: `${path}.src`,
              slide: slideName,
              message: `${where}の画像「${name}」がパッケージに入っていません。`,
              actual: name,
              aiHint: `Image "${name}" is referenced but not included in the package assets. Include the file or remove the src to make it a frame.`,
            });
          else
            warnings.push(
              `${where}の画像「${name}」が付属していないため、画像の枠として取り込みます。`,
            );
        }
      }
    });
  });
  return { errors, warnings };
}
