/**
 * LessonSpec engine: one validation/build engine shared by the app's
 * import entry, the standalone distribution file, and the
 * lesson-builder skill. See types.ts for the format and
 * vhslide-lesson-engine-stage0-design.md for the design.
 */
export * from "./types";
export { parseSpecText, canonicalJson, fnv1a64, specSeed, deterministicUuid, MAX_SPEC_BYTES } from "./normalize";
export { validateSpec, FIELD_KINDS, MAX_SLIDES, MAX_IMAGE_BYTES } from "./validate";
export type { Validation, ValidateOptions } from "./validate";
export { buildLesson, imageSize, imageMime, bytesToBase64 } from "./build";
export type { BuildOptions } from "./build";
export { buildFixRequest, teacherErrorLines } from "./report";
export { lessonSpecSchema } from "./schema";
export {
  createLessonPackage,
  readLessonPackage,
  MAX_PACKAGE_BYTES,
  MAX_PACKAGE_IMAGE_BYTES,
  MAX_PACKAGE_FILES,
} from "./package";
export type {
  LessonManifest,
  LessonPackageAsset,
  LessonPackageFile,
  LessonProvenance,
  ReadLessonPackage,
} from "./package";

import { LessonSpecError } from "./types";
import type { LessonAssets, LessonError, LessonSpec } from "./types";
import { parseSpecText } from "./normalize";
import { validateSpec } from "./validate";
import { buildLesson } from "./build";
import type { BuildOptions } from "./build";
import type { Deck } from "../model";

export type ImportResult = {
  deck: Deck;
  report: import("./types").BuildReport & { warnings: string[] };
  warnings: string[];
};

/**
 * The full import pipeline for a spec text: normalize, validate,
 * build. Throws LessonSpecError with structured errors when the spec
 * cannot be imported. `assets` maps asset names to bytes; image
 * blocks without an asset become frames.
 */
export function importSpecText(
  text: string,
  assets: LessonAssets = new Map(),
  options: BuildOptions & { missingImageIsError?: boolean } = {},
): ImportResult {
  const { value, warnings } = parseSpecText(text);
  return importSpecValue(value, assets, { ...options, warnings });
}

export function importSpecValue(
  value: unknown,
  assets: LessonAssets = new Map(),
  options: BuildOptions & {
    missingImageIsError?: boolean;
    warnings?: string[];
  } = {},
): ImportResult {
  const validation = validateSpec(value, {
    assets: new Set(assets.keys()),
    missingImageIsError: options.missingImageIsError ?? false,
  });
  const warnings = [...(options.warnings ?? []), ...validation.warnings];
  if (validation.errors.length)
    throw new LessonSpecError(validation.errors as LessonError[]);
  const { deck, report } = buildLesson(
    value as LessonSpec,
    assets,
    options,
  );
  return {
    deck,
    report: { ...report, warnings: [...warnings, ...report.warnings] },
    warnings: [...warnings, ...report.warnings],
  };
}
