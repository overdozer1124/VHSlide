/**
 * Builds the standalone LessonSpec distribution file
 * (dist-lessonspec/lessonspec.mjs) from the engine in
 * src/lessonEngine/. The bundle embeds the engine version and a
 * build hash computed from the engine sources, so a validation
 * report can name exactly which engine produced it.
 * Run with: npm run build:lessonspec
 */
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve_root();
function resolve_root() {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..");
}

const engineDir = join(root, "src", "lessonEngine");
const hash = createHash("sha256");
for (const name of readdirSync(engineDir).sort()) {
  if (name.endsWith(".ts") && !name.endsWith(".test.ts"))
    hash.update(readFileSync(join(engineDir, name)));
}
const buildHash = hash.digest("hex").slice(0, 12);

mkdirSync(join(root, "dist-lessonspec"), { recursive: true });
await build({
  entryPoints: [join(root, "tools", "lessonspec", "cli.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: join(root, "dist-lessonspec", "lessonspec.mjs"),
  define: { __LESSON_BUILD_HASH__: JSON.stringify(buildHash) },
  banner: {
    js: `// VHSlide LessonSpec engine (standalone distribution). Build ${buildHash}.`,
  },
});
console.log(`dist-lessonspec/lessonspec.mjs (build ${buildHash})`);
