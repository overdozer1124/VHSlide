/**
 * Lesson packages: a ZIP holding lesson-spec.json plus its image
 * assets, with a manifest in the same style as the app's backup
 * archives (src/backupArchive.ts): sha256 per file, path checks,
 * size limits, STORE-only entries. The finished deck JSON is never
 * packaged — the spec is the only source of truth, and every import
 * rebuilds from it. These limits mirror backupArchive's constants
 * (a test keeps the shared total in step).
 */
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { ENGINE_VERSION, LESSON_FORMAT, LESSONSPEC_VERSION } from "./types";
import type { LessonSpec } from "./types";
import { LessonSpecError } from "./types";
import { canonicalJson, specSeed } from "./normalize";

export const MAX_PACKAGE_BYTES = 300_000_000;
export const MAX_PACKAGE_IMAGE_BYTES = 6_000_000;
export const MAX_PACKAGE_FILES = 2002;

export type LessonProvenance = "textbook" | "ai-generated" | "teacher";

export type LessonPackageFile = {
  path: string;
  bytes: number;
  sha256: string;
  role: "spec" | "image";
  provenance?: LessonProvenance;
};

export type LessonManifest = {
  format: typeof LESSON_FORMAT;
  version: 1;
  specVersion: number;
  generator: { engine: string; hash: string };
  files: LessonPackageFile[];
};

export type LessonPackageAsset = {
  bytes: Uint8Array;
  provenance?: LessonProvenance;
};

async function hash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer as ArrayBuffer);
  return [...new Uint8Array(digest)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}

function packageError(message: string, aiHint?: string): LessonSpecError {
  return new LessonSpecError([
    { code: "PACKAGE_INVALID", path: "", message, aiHint },
  ]);
}

const ASSET_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export async function createLessonPackage(
  spec: LessonSpec,
  assets: Map<string, LessonPackageAsset> = new Map(),
): Promise<Uint8Array> {
  if (assets.size > MAX_PACKAGE_FILES - 2)
    throw packageError("パッケージのファイル数が上限を超えています。");
  const files: Record<string, Uint8Array> = {};
  const entries: LessonPackageFile[] = [];
  const specBytes = strToU8(canonicalJson(spec));
  files["lesson-spec.json"] = specBytes;
  entries.push({
    path: "lesson-spec.json",
    bytes: specBytes.length,
    sha256: await hash(specBytes),
    role: "spec",
  });
  let total = specBytes.length;
  for (const [name, asset] of assets) {
    if (!ASSET_NAME.test(name))
      throw packageError(`画像の名前「${name}」に使えない文字があります。`);
    if (asset.bytes.length > MAX_PACKAGE_IMAGE_BYTES)
      throw packageError(`画像「${name}」が大きすぎます（1枚6MBまで）。`);
    total += asset.bytes.length;
    if (total > MAX_PACKAGE_BYTES)
      throw packageError("パッケージ全体の容量上限を超えています。");
    const path = `assets/${name}`;
    files[path] = asset.bytes;
    entries.push({
      path,
      bytes: asset.bytes.length,
      sha256: await hash(asset.bytes),
      role: "image",
      ...(asset.provenance ? { provenance: asset.provenance } : {}),
    });
  }
  const manifest: LessonManifest = {
    format: LESSON_FORMAT,
    version: 1,
    specVersion: LESSONSPEC_VERSION,
    generator: { engine: ENGINE_VERSION, hash: specSeed(spec) },
    files: entries,
  };
  files["manifest.json"] = strToU8(JSON.stringify(manifest));
  return zipSync(files, { level: 0 });
}

export type ReadLessonPackage = {
  spec: unknown;
  assets: Map<string, Uint8Array>;
  manifest: LessonManifest;
};

export async function readLessonPackage(
  bytes: Uint8Array,
): Promise<ReadLessonPackage> {
  if (bytes.length > MAX_PACKAGE_BYTES)
    throw packageError("パッケージは300MBまでです。");
  let total = 0;
  const seen = new Set<string>();
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (
          seen.has(f.name) ||
          seen.size >= MAX_PACKAGE_FILES ||
          !/^(manifest\.json|lesson-spec\.json|assets\/[A-Za-z0-9][A-Za-z0-9._-]*)$/.test(f.name)
        )
          throw packageError("パッケージ内のファイル名が正しくありません。");
        seen.add(f.name);
        total += f.originalSize;
        const max =
          f.name === "manifest.json"
            ? 1_000_000
            : f.name === "lesson-spec.json"
              ? 5_000_000
              : MAX_PACKAGE_IMAGE_BYTES;
        if (
          f.compression !== 0 ||
          f.size !== f.originalSize ||
          f.originalSize > max ||
          total > MAX_PACKAGE_BYTES
        )
          throw packageError("パッケージ内の形式または容量が上限を超えています。");
        return true;
      },
    });
  } catch (error) {
    if (error instanceof LessonSpecError) throw error;
    throw packageError(
      "パッケージを読み込めません。VHSlideの教材パッケージ（.zip）を選び直してください。",
    );
  }
  let manifest: LessonManifest;
  try {
    manifest = JSON.parse(
      strFromU8(files["manifest.json"] ?? new Uint8Array()),
    ) as LessonManifest;
  } catch {
    throw packageError("パッケージのmanifestが読み取れません。");
  }
  if (
    manifest?.format !== LESSON_FORMAT ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.files) ||
    manifest.files.length + 1 !== seen.size
  )
    throw packageError("対応する教材パッケージではありません。");
  const checked = new Set<string>();
  const assets = new Map<string, Uint8Array>();
  let specText: string | undefined;
  for (const entry of manifest.files) {
    if (
      !entry ||
      typeof entry.path !== "string" ||
      entry.path === "manifest.json" ||
      checked.has(entry.path) ||
      !Object.hasOwn(files, entry.path)
    )
      throw packageError("パッケージのファイル一覧が正しくありません。");
    checked.add(entry.path);
    const file = files[entry.path];
    if (
      entry.bytes !== file.length ||
      typeof entry.sha256 !== "string" ||
      (await hash(file)) !== entry.sha256
    )
      throw packageError(
        "パッケージが破損しています。元のファイルを選び直してください。",
      );
    if (entry.path === "lesson-spec.json") specText = strFromU8(file);
    else if (entry.path.startsWith("assets/"))
      assets.set(entry.path.slice("assets/".length), file);
  }
  if (specText === undefined)
    throw packageError("パッケージに lesson-spec.json がありません。");
  let spec: unknown;
  try {
    spec = JSON.parse(specText);
  } catch {
    throw packageError("lesson-spec.json がJSONとして読み取れません。");
  }
  return { spec, assets, manifest };
}
