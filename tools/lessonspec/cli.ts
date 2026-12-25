/**
 * Entry point for the standalone LessonSpec distribution file
 * (lessonspec.mjs). Bundled by tools/lessonspec/build-distribution.mjs
 * with esbuild; the bundle embeds the engine version and a build
 * hash. Commands:
 *   check <spec.json>            validate + build in memory, print a report
 *   build <spec.json> <out.json> write the deck JSON, print the report
 *   pack  <spec.json> <out.zip>  write a lesson package (spec + assets)
 * Image files are read from the spec file's folder, using the names
 * the spec references. The programmatic exports below are what the
 * lesson-builder skill uses.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  ENGINE_VERSION,
  LessonSpecError,
  buildFixRequest,
  createLessonPackage,
  importSpecText,
  importSpecValue,
  parseSpecText,
  teacherErrorLines,
} from "../../src/lessonEngine/index";
import type {
  LessonAssets,
  LessonSpec,
} from "../../src/lessonEngine/index";
import { serializeDeck } from "../../src/model";

declare const __LESSON_BUILD_HASH__: string | undefined;
export const BUILD_HASH =
  typeof __LESSON_BUILD_HASH__ === "string" ? __LESSON_BUILD_HASH__ : "dev";
export { ENGINE_VERSION };
export { importSpecText, importSpecValue, createLessonPackage, serializeDeck };
export type { LessonSpec };

function loadAssets(spec: LessonSpec, specDir: string): LessonAssets {
  const assets: LessonAssets = new Map();
  // Defensive: a malformed spec is validation's job to report; asset
  // loading must not crash before validation runs.
  const slides = Array.isArray(spec?.slides) ? spec.slides : [];
  for (const slide of slides) {
    const blocks = Array.isArray(slide?.blocks) ? slide.blocks : [];
    for (const block of blocks) {
      if (!block || block.type !== "image") continue;
      const name = block.src ?? block.path;
      if (!name || assets.has(name)) continue;
      try {
        assets.set(name, {
          bytes: new Uint8Array(readFileSync(resolve(specDir, name))),
        });
      } catch {
        // Missing files are reported by validation/build as frames
        // or IMAGE_MISSING, with the spec's own wording.
      }
    }
  }
  return assets;
}

function readSpec(path: string): { text: string; dir: string } {
  const abs = resolve(path);
  return { text: readFileSync(abs, "utf8"), dir: dirname(abs) };
}

async function main(argv: string[]): Promise<number> {
  const [command, specPath, outPath] = argv;
  console.log(`lessonspec engine ${ENGINE_VERSION} (build ${BUILD_HASH})`);
  if (!command || !specPath || (command !== "check" && !outPath)) {
    console.error(
      "usage: lessonspec.mjs check <spec.json> | build <spec.json> <out.json> | pack <spec.json> <out.zip>",
    );
    return 2;
  }
  const { text, dir } = readSpec(specPath);
  try {
    const { value } = parseSpecText(text);
    const spec = value as LessonSpec;
    const assets = loadAssets(spec, dir);
    if (command === "pack") {
      // Gate: never pack a spec the engine would refuse to build.
      importSpecValue(spec, assets);
      const zip = await createLessonPackage(
        spec,
        new Map(
          [...assets].map(([name, a]) => [
            name.split("/").pop()!,
            { bytes: a.bytes },
          ]),
        ),
      );
      writeFileSync(resolve(outPath!), zip);
      console.log(`WROTE: ${outPath}`);
      return 0;
    }
    const { deck, report } = importSpecValue(spec, assets);
    console.log(
      JSON.stringify(
        {
          title: spec.title,
          slides: report.slides.length,
          fields: report.fields.length,
          images: report.images,
          frames: report.frames,
          warnings: report.warnings,
          seed: report.seed,
        },
        null,
        2,
      ),
    );
    if (command === "build") {
      writeFileSync(resolve(outPath!), serializeDeck(deck));
      console.log(`WROTE: ${outPath}`);
    }
    return 0;
  } catch (error) {
    if (error instanceof LessonSpecError) {
      console.error(teacherErrorLines(error.errors).join("\n"));
      console.error("\n--- AIへの修正依頼 ---\n");
      console.error(buildFixRequest(error.errors));
      return 1;
    }
    throw error;
  }
}

const invoked = process.argv[1] ?? "";
if (/lessonspec\.(mjs|ts)$/.test(invoked) || invoked.endsWith("cli.ts")) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
