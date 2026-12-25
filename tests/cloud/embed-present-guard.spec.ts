import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { blank } from "../../src/model";
const headers = { Origin: "http://127.0.0.1:3187" };
async function signIn(page: Page, name: string) {
  const credential =
    process.env.VHSLIDE_TEST_BACKEND === "cloudflare"
      ? await (await page.request.get(`/__test/token?name=${name}`)).text()
      : name;
  expect(
    (
      await page.request.post("/api/auth/google", {
        headers,
        data: { credential },
      })
    ).status(),
  ).toBe(200);
}

// A plain framed app (no bridge): a counter button. Presentation
// starts in "keys to app" mode (0.199.1: directly operable, no
// operate button). Slides with an embed show a persistent toggle
// (0.200.0): switching to "keys to slide" shields the app so arrow
// keys and Escape reach the presentation again. Slides without an
// embed never show the toggle. Visited slides stay alive behind the
// current one (0.201.0), so the app's state survives navigation in
// both the presentation and the editor.
const framedApp = `<!doctype html><html><head><meta charset="utf-8">
<style>body{margin:0;font-family:sans-serif}h1{background:#2f6a45;color:#ffffff;padding:24px;margin:0}p{padding:16px;font-size:20px;color:#263d39}</style>
</head><body><h1>テストアプリ</h1>
<p id="count">0</p><button id="inc" type="button">増やす</button>
<script>document.getElementById("inc").addEventListener("click",()=>{var c=document.getElementById("count");c.textContent=String(Number(c.textContent)+1);});</script>
</body></html>`;

test("presentation toggles key target on embed slides only", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "guardhost");
  await page.route("https://example.com/app", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: framedApp,
    });
  });
  const first = {
    ...blank(0, 0),
    title: "アプリのページ",
    elements: [
      {
        id: "embedel",
        type: "shape",
        shape: "rect",
        x: 40,
        y: 40,
        w: 880,
        h: 460,
        fill: "#ffffff",
        stroke: "#173d38",
        embed: { url: "https://example.com/app" },
      },
    ],
  };
  const second = { ...blank(1, 0), title: "次のページ", elements: [] };
  const created = await page.request.post("/api/decks", {
    headers,
    data: { version: 1, title: "発表キートグルの検証", slides: [first, second] },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  await page.goto(`/?room=${id}`);
  await page
    .getByRole("button", { name: "発表する", exact: true })
    .click();
  const present = page.locator(".present-mode");
  await expect(present).toBeVisible();
  await expect(present.locator(".present-caption")).toContainText(
    "アプリのページ",
  );
  const embed = present.locator(".slide-embed");
  const toggle = present.locator(".present-key-toggle");
  const frame = page.frameLocator(".present-mode .slide-embed iframe");
  await expect(frame.locator("#count")).toHaveText("0");

  // Default: keys go to the app; the app is directly operable and
  // there is no "operate" button (0.199.1 behavior is preserved).
  await expect(toggle).toBeVisible();
  await expect(toggle).toContainText("キー：アプリ");
  await expect(
    embed.getByRole("button", { name: "アプリを操作する" }),
  ).toHaveCount(0);
  await expect(embed.locator(".slide-embed-shield")).toHaveCount(0);
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("1");

  // Switch to slide keys: the app is shielded, clicks no longer reach
  // it, and the arrow keys navigate again.
  await toggle.click();
  await expect(toggle).toContainText("キー：スライド");
  const shield = embed.locator(".slide-embed-shield.is-key-shield");
  await expect(shield).toBeVisible();
  await shield.click();
  await expect(frame.locator("#count")).toHaveText("1");
  await page.keyboard.press("ArrowRight");
  await expect(present.locator(".present-caption")).toContainText(
    "次のページ",
  );

  // A slide without an embed never shows the toggle.
  await expect(present.locator(".present-key-toggle")).toHaveCount(0);

  // The chosen mode persists across slides.
  await page.keyboard.press("ArrowLeft");
  await expect(present.locator(".present-caption")).toContainText(
    "アプリのページ",
  );
  await expect(toggle).toContainText("キー：スライド");
  await expect(shield).toBeVisible();

  // Switch back: the app is operable again, and because visited
  // slides stay alive (0.201.0), the counter kept its value.
  await toggle.click();
  await expect(toggle).toContainText("キー：アプリ");
  await expect(embed.locator(".slide-embed-shield")).toHaveCount(0);
  await expect(frame.locator("#count")).toHaveText("1");
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("2");
});

test("editor keeps a visited slide's app state across page switches", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "keephost");
  await page.route("https://example.com/app", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: framedApp,
    });
  });
  const first = {
    ...blank(0, 0),
    title: "アプリのページ",
    elements: [
      {
        id: "embedel",
        type: "shape",
        shape: "rect",
        x: 40,
        y: 40,
        w: 880,
        h: 460,
        fill: "#ffffff",
        stroke: "#173d38",
        embed: { url: "https://example.com/app" },
      },
    ],
  };
  const second = { ...blank(0, 1), title: "次のページ", elements: [] };
  const created = await page.request.post("/api/decks", {
    headers,
    data: { version: 1, title: "編集キープの検証", slides: [first, second] },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  await page.goto(`/?room=${id}`);
  await page.locator(".slide-card").first().click();
  const pager = page.locator(".editor-pager");
  await expect(pager).toBeVisible();
  const embed = pager.locator(".slide-embed");
  await expect(embed).toBeVisible();
  const frame = page.frameLocator(".editor-pager .slide-embed iframe");
  await expect(frame.locator("#count")).toHaveText("0");

  // Operate the app in the editor and advance the counter.
  await embed.getByRole("button", { name: "アプリを操作する" }).click();
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("1");

  // Switch to the other page and back: the app kept its state.
  await page.locator(".rail-trigger").nth(1).click();
  await expect(page.locator(".canvas-page-position")).toContainText("2.1");
  await page.locator(".rail-trigger").nth(0).click();
  await expect(page.locator(".canvas-page-position")).toContainText("1.1");
  await expect(frame.locator("#count")).toHaveText("1");
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("2");
});
