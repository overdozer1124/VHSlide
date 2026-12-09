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

// A plain framed app (no bridge): a counter button. Clicking it gives
// the frame keyboard focus, which is exactly the reported failure:
// once the app has focus, the presentation's arrow keys and Escape
// stop arriving.
const framedApp = `<!doctype html><html><head><meta charset="utf-8">
<style>body{margin:0;font-family:sans-serif}h1{background:#2f6a45;color:#ffffff;padding:24px;margin:0}p{padding:16px;font-size:20px;color:#263d39}</style>
</head><body><h1>テストアプリ</h1>
<p id="count">0</p><button id="inc" type="button">増やす</button>
<script>document.getElementById("inc").addEventListener("click",()=>{var c=document.getElementById("count");c.textContent=String(Number(c.textContent)+1);});</script>
</body></html>`;

test("presentation guards the embedded app until operated, and navigation always recovers", async ({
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
    data: { version: 1, title: "発表ガード検証", slides: [first, second] },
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
  const shield = embed.locator(".slide-embed-shield.is-present-guard");
  const operate = embed.getByRole("button", { name: "アプリを操作する" });
  await expect(shield).toBeVisible();
  await expect(operate).toBeVisible();
  const frame = page.frameLocator(".present-mode .slide-embed iframe");
  await expect(frame.locator("#count")).toHaveText("0");

  // Guarded: touches on the app area stay with the presentation — the
  // app does not receive the click, and the arrow keys still move.
  await shield.click();
  await expect(frame.locator("#count")).toHaveText("0");
  await page.keyboard.press("ArrowRight");
  await expect(present.locator(".present-caption")).toContainText(
    "次のページ",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(present.locator(".present-caption")).toContainText(
    "アプリのページ",
  );

  // Operate: the app receives clicks. While it has focus, the arrow
  // keys go to the app (the slide must not move behind it).
  await operate.click();
  await expect(shield).toHaveCount(0);
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("1");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  await expect(present.locator(".present-caption")).toContainText(
    "アプリのページ",
  );

  // End operation: navigation recovers without a reload, and Escape
  // exits the presentation again.
  await embed
    .getByRole("button", { name: "操作を終わる（スライド移動に戻る）" })
    .click();
  await page.keyboard.press("ArrowRight");
  await expect(present.locator(".present-caption")).toContainText(
    "次のページ",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".present-mode")).toHaveCount(0);
});
