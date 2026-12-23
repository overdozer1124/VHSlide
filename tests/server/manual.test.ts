import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { inlineScriptSources, resolveManual } from "../../server/manual.ts";

let root = "";
before(async () => {
  root = await mkdtemp(join(tmpdir(), "vhslide-manual-"));
  await mkdir(join(root, "manual/ch05/text-format"), { recursive: true });
  for (const file of [
    "index.html",
    "manual/index.html",
    "manual/print.html",
    "manual/book-1.0.0.pdf",
    "manual/ch05/text-format/index.html",
  ])
    await writeFile(join(root, file), "x");
});
after(() => rm(root, { recursive: true, force: true }));

test("manual URLs resolve like Cloudflare's static assets", () => {
  const file = (path: string) => ({ file: join(root, path) });
  for (const [path, expected] of [
    ["/manual/", file("manual/index.html")],
    ["/manual", { redirect: "/manual/" }],
    ["/manual/index.html", { redirect: "/manual/" }],
    ["/manual/ch05/text-format/", file("manual/ch05/text-format/index.html")],
    ["/manual/ch05/text-format", { redirect: "/manual/ch05/text-format/" }],
    ["/manual/print", file("manual/print.html")],
    ["/manual/print.html", { redirect: "/manual/print" }],
    ["/manual/print/", { redirect: "/manual/print" }],
    ["/manual/book-1.0.0.pdf", file("manual/book-1.0.0.pdf")],
    ["/manual/missing", undefined],
    ["/manual/missing.png", undefined],
    ["/manuals", undefined],
    ["/", undefined],
  ] as const)
    assert.deepEqual(resolveManual(root, path), expected, path);
});

test("only the page's own inline scripts are allowed", () => {
  const hash = createHash("sha256").update("a()").digest("base64");
  assert.equal(
    inlineScriptSources("<p>x</p><script>a()</script>"),
    ` 'sha256-${hash}'`,
  );
  assert.equal(inlineScriptSources("<p>x</p>"), "");
});
