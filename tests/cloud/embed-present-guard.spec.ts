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

// A plain framed app (no bridge): a counter button. In presentation
// the app is directly operable (owner's decision, 0.199.1): no shield
// and no "operate" button — a click on the app reaches the app at
// once. The trade-off is accepted: while the app holds keyboard
// focus, arrow keys and Escape go to the app; slide movement then
// uses the on-screen buttons.
const framedApp = `<!doctype html><html><head><meta charset="utf-8">
<style>body{margin:0;font-family:sans-serif}h1{background:#2f6a45;color:#ffffff;padding:24px;margin:0}p{padding:16px;font-size:20px;color:#263d39}</style>
</head><body><h1>テストアプリ</h1>
<p id="count">0</p><button id="inc" type="button">増やす</button>
<script>document.getElementById("inc").addEventListener("click",()=>{var c=document.getElementById("count");c.textContent=String(Number(c.textContent)+1);});</script>
</body></html>`;

test("presentation leaves the embedded app directly operable", async ({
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
    data: { version: 1, title: "発表アプリ直接操作の検証", slides: [first, second] },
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
  // No shield, no operate/end buttons in presentation.
  await expect(embed.locator(".slide-embed-shield")).toHaveCount(0);
  await expect(
    embed.getByRole("button", { name: "アプリを操作する" }),
  ).toHaveCount(0);
  const frame = page.frameLocator(".present-mode .slide-embed iframe");
  await expect(frame.locator("#count")).toHaveText("0");

  // The app receives clicks directly, without any mode switch.
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("1");
  await frame.getByRole("button", { name: "増やす" }).click();
  await expect(frame.locator("#count")).toHaveText("2");
});
