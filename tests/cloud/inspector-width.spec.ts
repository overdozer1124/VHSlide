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

test("the inspector width is adjustable and remembered", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "inspwidthhost");
  const created = await page.request.post("/api/decks", {
    headers,
    data: {
      version: 1,
      title: "設定バー幅の検証",
      slides: [{ ...blank(0, 0), title: "ページ" }],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const openEditor = async () => {
    // Wait until the room's deck (not the initial sample) is on screen,
    // then open its only page in the editor.
    await expect(
      page.getByRole("textbox", { name: "作品のタイトル" }),
    ).toHaveValue("設定バー幅の検証");
    await page.locator('button.thumbnail[aria-current="page"]').click();
    await expect(page.locator(".inspector")).toBeVisible({
      timeout: 10_000,
    });
  };
  await page.goto(`/?room=${id}`);
  await openEditor();

  const inspector = page.locator(".inspector");
  const handle = page.getByRole("separator", { name: "設定バーの幅" });
  await expect(handle).toBeVisible();
  // Default is wider than the old fixed width now that the base is scaled
  // by 130% (280px base, or 252px under the narrow-viewport breakpoint).
  const before = (await inspector.boundingBox())!.width;
  expect(before).toBeGreaterThan(320);
  expect(before).toBeLessThan(375);

  // Keyboard: ArrowLeft widens by 5% of the base width (~14px).
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await expect
    .poll(async () => (await inspector.boundingBox())!.width)
    .toBeGreaterThan(before + 6);

  // Mouse drag to the left widens it further.
  const handleBox = (await handle.boundingBox())!;
  const midY = handleBox.y + handleBox.height / 2;
  await page.mouse.move(handleBox.x + 3, midY);
  await page.mouse.down();
  await page.mouse.move(handleBox.x - 60, midY, { steps: 6 });
  await page.mouse.up();
  const widened = (await inspector.boundingBox())!.width;
  expect(widened).toBeGreaterThan(before + 40);

  // The chosen width survives a reload (stored preference).
  await page.reload();
  await openEditor();
  const afterReload = (await page.locator(".inspector").boundingBox())!.width;
  expect(Math.abs(afterReload - widened)).toBeLessThan(3);

  // Double-click resets to the default width.
  await page
    .getByRole("separator", { name: "設定バーの幅" })
    .dblclick();
  await expect
    .poll(async () => (await page.locator(".inspector").boundingBox())!.width)
    .toBeLessThan(afterReload - 40);
});
