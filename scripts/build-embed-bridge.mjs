// 埋め込みアプリの約束（docs/embed-apps.md）の配布物を、読みやすい正本から作る。
//   src/embed-bridge.js        → src/embedBridgeScript.ts（橋渡しスクリプト）
//   docs/embed-apps.md ほか    → src/embedDocs.ts（サーバーが /v1/ で配信）
// 実行: node scripts/build-embed-bridge.mjs
// 正本と生成物の一致は src/embedBridgeScript.test.ts で確かめる。
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const source = read("src/embed-bridge.js");
writeFileSync(
  new URL("../src/embedBridgeScript.ts", import.meta.url),
  `// The embed bridge script — GENERATED from src/embed-bridge.js by
// scripts/build-embed-bridge.mjs; edit that file and re-run the script.
// Injected by the servers into uploaded user apps (withEmbedBridge in
// userApps.ts) and served for external apps at /v1/embed-bridge.js
// by both the Node server and Cloudflare. Protocol version 1 (snapshot
// for thumbnails, hello/output/ready for saving app results into
// worksheet answers). Public spec: docs/embed-apps.md
export const EMBED_BRIDGE_PATH = "/v1/embed-bridge.js";
export const embedBridgeHeaders: Record<string, string> = {
  "Content-Type": "text/javascript; charset=utf-8",
  "Cache-Control": "public, max-age=300",
  "Access-Control-Allow-Origin": "*",
};
export const EMBED_BRIDGE_SCRIPT = ${JSON.stringify(source)};
`,
);
writeFileSync(
  new URL("../src/embedDocs.ts", import.meta.url),
  `// GENERATED from docs/embed-apps.md and docs/embed-apps-prompt.md by
// scripts/build-embed-bridge.mjs. Served (server-side only) at /v1/ so
// teachers and app authors can read them from VHSlide itself.
const PLACEHOLDER = "https://（VHSlide のアドレス）";
const docs: Record<string, string> = {
  "/v1/embed-apps.md": ${JSON.stringify(read("docs/embed-apps.md"))},
  "/v1/embed-apps-prompt.md": ${JSON.stringify(read("docs/embed-apps-prompt.md"))},
};
/** The document for a path, with this VHSlide's own address filled in. */
export function embedDoc(path: string, origin: string): string | undefined {
  const text = Object.hasOwn(docs, path) ? docs[path] : undefined;
  return text?.split(PLACEHOLDER).join(origin);
}
export const embedDocHeaders: Record<string, string> = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "public, max-age=300",
};
`,
);
