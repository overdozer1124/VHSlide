import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createApplication } from "../../server/app.ts";

const cwd = process.cwd();
const consolePage = "<p>console</p><script>a()</script>";
let directory = "",
  base = "",
  app: ReturnType<typeof createApplication>;

// The server reads `dist` from the working directory; use a small stand-in so
// the test does not depend on a build.
before(async () => {
  directory = await mkdtemp(join(tmpdir(), "vhslide-operate-page-"));
  await mkdir(join(directory, "dist"));
  await writeFile(join(directory, "dist/index.html"), "app");
  await writeFile(join(directory, "dist/operate.html"), consolePage);
  process.chdir(directory);
  app = createApplication({
    directory: join(directory, "data"),
    origin: "http://vhslide.test",
    clientId: "",
  });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
});
after(async () => {
  await app.close();
  process.chdir(cwd);
  await rm(directory, { recursive: true, force: true });
});

const get = (path: string) => fetch(base + path, { redirect: "manual" });

test("the operations console is served at /operate with its own script allowed", async () => {
  const response = await get("/operate");
  assert.equal(response.status, 200);
  assert.equal(await response.text(), consolePage);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const hash = createHash("sha256").update("a()").digest("base64");
  const policy = response.headers.get("content-security-policy")!;
  assert.ok(policy.includes(`script-src 'self' 'sha256-${hash}'`), policy);
});

test("the other console spellings redirect to /operate and keep the query", async () => {
  for (const [path, location] of [
    ["/operate/", "/operate"],
    ["/operate.html", "/operate"],
    ["/operate/?a=1&b=2", "/operate?a=1&b=2"],
    ["/operate.html?a=1", "/operate?a=1"],
  ]) {
    const response = await get(path);
    assert.equal(response.status, 307, path);
    assert.equal(response.headers.get("location"), location, path);
  }
});

test("other paths still fall back to the app page", async () => {
  for (const path of ["/", "/no-such-page", "/operates", "/operate/foo"]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), "app", path);
    assert.ok(
      !response.headers.get("content-security-policy")!.includes("sha256-"),
      path,
    );
  }
});
