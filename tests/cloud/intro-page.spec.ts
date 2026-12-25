import { expect, test, type Page } from "@playwright/test";
import { INTRO_OPENED_KEY } from "../../src/introPage";
import { scopeFixture, scopeLogin } from "../support/scopeCloud";

// The shared config marks the introduction as seen; these start without it.
test.use({ storageState: { cookies: [], origins: [] } });
const intro = (page: Page) => page.getByRole("main", { name: "VHSlideの紹介" });
/** Resolves once the app has the session answer, so "not shown" is real. */
async function settled(page: Page, path: string) {
  const session = page.waitForResponse("**/api/session");
  await page.goto(path);
  await (await session).finished();
  await expect(
    page.getByRole("button", { name: "クラウド", exact: true }),
  ).toBeAttached();
  await page.waitForTimeout(300);
}

test("a first visit shows the introduction, and opening the app is remembered", async ({
  page,
}) => {
  await page.goto("/");
  await expect(intro(page)).toBeVisible();
  await expect(page.locator(".app-shell")).toHaveAttribute("inert", "");
  const manual = page.getByRole("link", { name: "使い方マニュアル" });
  await expect(manual).toHaveAttribute("target", "_blank");
  expect(await manual.evaluate((a: HTMLAnchorElement) => a.href)).toBe(
    new URL("/manual/", page.url()).href,
  );
  for (const image of await intro(page).locator("img").all())
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

  await page.getByRole("button", { name: "アプリを開く" }).click();
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator(".slide-card").first()).toBeVisible();
  await page.locator(".thumbnail").first().click();
  await expect(page.locator(".editor-pager")).toBeVisible();

  await settled(page, "/");
  await expect(intro(page)).toHaveCount(0);

  await page.getByRole("button", { name: "VHSlideについて" }).click();
  await expect(intro(page)).toBeVisible();
  await page.getByRole("button", { name: "アプリを開く" }).click();
  await expect(intro(page)).toHaveCount(0);
});

test("a browser with the record goes straight to the app", async ({ page }) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, "1"),
    INTRO_OPENED_KEY,
  );
  await settled(page, "/");
  await expect(intro(page)).toHaveCount(0);
});

test("invitation and room links are not covered", async ({ page }) => {
  for (const path of ["/?join=unknown", "/?room=unknown"]) {
    await settled(page, path);
    await expect(intro(page)).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "クラウドの作品" }),
    ).toBeVisible();
  }
});

test("a signed-in visitor is not interrupted, even after signing out", async ({
  page,
}) => {
  await scopeLogin(page, "intro-user");
  await settled(page, "/");
  await expect(intro(page)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "VHSlideについて" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "クラウド", exact: true }).click();
  await page.getByRole("button", { name: "サインアウト" }).click();
  await expect(
    page.getByRole("button", { name: "VHSlideについて" }),
  ).toBeAttached();
  await expect(intro(page)).toHaveCount(0);
});

test("a signed-in visitor opens a work directly", async ({ page }) => {
  await scopeFixture(page, "intro-room");
  await expect(intro(page)).toHaveCount(0);
});

for (const [name, width, height] of [
  ["desktop", 1440, 1000],
  ["phone", 390, 844],
] as const)
  test(`the page fits a ${name} width`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(intro(page)).toBeVisible();
    expect(
      await intro(page).evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
    const directory = process.env.INTRO_EVIDENCE_DIR;
    if (!directory || info.project.name !== "cloud-desktop") return;
    // Grow the window to the page's length so one picture holds all of it.
    const full = await intro(page).evaluate((el) => el.scrollHeight);
    await page.setViewportSize({ width, height: full });
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${directory}/intro-${name}.png` });
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "アプリを開く" }).click();
    await page.screenshot({ path: `${directory}/app-${name}.png` });
  });
