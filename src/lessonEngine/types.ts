/**
 * LessonSpec: the declarative format an AI (or a teacher) writes to
 * describe one lesson, which the engine in this folder validates and
 * builds into a VHSlide deck. The engine is shared by three callers:
 * the app's import entry, the standalone distribution file, and the
 * lesson-builder skill. It must not depend on React, the network, or
 * Node-specific APIs; images arrive as name + bytes.
 */
import type { WorksheetField } from "../worksheets";
import type { ChartKind } from "../chartData";

export const LESSONSPEC_FORMAT = "vhslide-lessonspec";
export const LESSONSPEC_VERSION = 1;
export const LESSON_FORMAT = "vhslide-lesson";
export const ENGINE_VERSION = "1.0.0";

export type FieldSpec = {
  id: string;
  label: string;
  kind?: WorksheetField["kind"];
  options?: string[];
  placeholder?: string;
  section?: string;
  wide?: boolean;
  /** Height of the response box when placed on a slide. */
  height?: number;
};

export type ImageBlock = {
  type: "image";
  /** Asset name inside the lesson package (or the key the caller
   * supplies in the assets map). Omit for a frame the teacher fills
   * in after import. `path` is the legacy name from the skill era. */
  src?: string;
  path?: string;
  caption?: string;
  /** What the picture should show (used for frames). */
  note?: string;
  /** Where the picture comes from, e.g. 教科書p.34 図2 (frames). */
  source?: string;
  /** File name the teacher is expected to supply (frames). */
  fileName?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
};

export type Block =
  | { type: "title"; text: string; sub?: string }
  | { type: "heading"; text: string }
  | {
      type: "body";
      lines: string[];
      fontSize?: number;
      bullets?: boolean;
      x?: number;
      y?: number;
      w?: number;
      h?: number;
    }
  | {
      type: "question";
      field: string;
      prompt?: string;
      x?: number;
      y?: number;
      w?: number;
      h?: number;
    }
  | { type: "checks"; fields: string[]; heading?: string; cols?: number }
  | {
      type: "chart";
      kind?: ChartKind;
      title: string;
      points: { label: string; value: number; color?: string }[];
      showValues?: boolean;
      showLegend?: boolean;
      x?: number;
      y?: number;
      w?: number;
      h?: number;
    }
  | ImageBlock
  | {
      type: "boxes";
      items: { text: string; fill?: string }[];
      cols?: number;
      boxH?: number;
      heading?: string;
    }
  | { type: "worksheet" };

export const BLOCK_TYPES = [
  "title",
  "heading",
  "body",
  "question",
  "checks",
  "chart",
  "image",
  "boxes",
  "worksheet",
] as const;

export type SlideSpec = {
  title: string;
  at: [number, number];
  notes?: string;
  background?: string;
  blocks: Block[];
};

export type LessonSpec = {
  format: typeof LESSONSPEC_FORMAT;
  specVersion: typeof LESSONSPEC_VERSION;
  title: string;
  /** Free-form planning notes (goals, rubric, ...). The engine
   * ignores this; it is a place for the author's own information. */
  memo?: unknown;
  worksheet: {
    title: string;
    description?: string;
    fields: FieldSpec[];
  };
  slides: SlideSpec[];
};

/** The spec as it arrives, before the format markers are checked. */
export type RawLessonSpec = Omit<LessonSpec, "format" | "specVersion"> & {
  format?: string;
  specVersion?: number;
};

export type LessonErrorCode =
  | "NOT_LESSONSPEC"
  | "SPEC_PARSE_ERROR"
  | "OUTPUT_TRUNCATED"
  | "SPEC_TOO_LARGE"
  | "TITLE_MISSING"
  | "MISSING_WORKSHEET"
  | "DUPLICATE_FIELD_ID"
  | "UNKNOWN_FIELD_KIND"
  | "SECTION_INCOMPLETE"
  | "UNKNOWN_BLOCK_TYPE"
  | "UNKNOWN_FIELD_REF"
  | "CHECKS_FIELD_KIND"
  | "CHART_DATA_INVALID"
  | "IMAGE_MISSING"
  | "IMAGE_TOO_LARGE"
  | "IMAGE_BAD_TYPE"
  | "TOO_MANY_SLIDES"
  | "SLIDES_MISSING"
  | "ELEMENT_OUT_OF_BOUNDS"
  | "PACKAGE_INVALID";

export type LessonError = {
  code: LessonErrorCode;
  /** JSON path of the offending value, e.g. slides[2].blocks[1]. */
  path: string;
  /** Human location for teachers, e.g. スライド3「導入」の2番目. */
  slide?: string;
  /** Plain message for teachers. */
  message: string;
  expected?: string;
  actual?: string;
  /** Detail folded into the AI fix request. */
  aiHint?: string;
};

export class LessonSpecError extends Error {
  errors: LessonError[];
  constructor(errors: LessonError[]) {
    super(errors.map((e) => e.message).join("\n"));
    this.name = "LessonSpecError";
    this.errors = errors;
  }
}

export type LessonFrame = {
  slideTitle: string;
  elementId: string;
  note?: string;
  source?: string;
  fileName?: string;
};

export type BuildReport = {
  slides: { title: string; at: [number, number]; blocks: string[] }[];
  fields: { id: string; label: string; placedOn: string[] }[];
  images: { path: string; bytes: number }[];
  frames: LessonFrame[];
  warnings: string[];
  /** Deterministic seed derived from the spec content. */
  seed: string;
  engineVersion: string;
};

export type LessonAsset = { bytes: Uint8Array };
export type LessonAssets = Map<string, LessonAsset>;
