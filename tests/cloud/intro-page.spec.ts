import { expect, test, type Page } from "@playwright/test";
import { INTRO_OPENED_KEY } from "../../src/introPage";
import { scopeFixture, scopeLogin } from "../support/scopeCloud";

// The shared config marks the introduction as seen; these start without it.
test.use({ storageState: { cookies: [], origins: [] } });
const intro = (page: Page) => page.getByRole("main", { name: "VHSlideの紹介" });
/** The bar, the hero, the closing call and the footer each have both. */
const openButtons = (page: Page) =>
  intro(page).getByRole("button", { name: "アプリを開く" });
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
  const manuals = await intro(page)
    .getByRole("link", { name: "使い方マニュアル" })
    .all();
  expect(manuals).toHaveLength(4);
  for (const manual of manuals) {
    await expect(manual).toHaveAttribute("target", "_blank");
    await expect(manual).toHaveAttribute("rel", "noopener");
    expect(await manual.evaluate((a: HTMLAnchorElement) => a.href)).toBe(
      new URL("/manual/", page.url()).href,
    );
  }
  for (const image of await intro(page).locator("img").all())
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

  await openButtons(page).first().click();
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator(".slide-card").first()).toBeVisible();
  await page.locator(".thumbnail").first().click();
  await expect(page.locator(".editor-pager")).toBeVisible();

  await settled(page, "/");
  await expect(intro(page)).toHaveCount(0);

  await page.getByRole("button", { name: "VHSlideについて" }).click();
  await expect(intro(page)).toBeVisible();
  await openButtons(page).first().click();
  await expect(intro(page)).toHaveCount(0);
});

test("every open button closes the introduction", async ({ page }) => {
  await page.goto("/");
  await expect(openButtons(page)).toHaveCount(4);
  for (let index = 0; index < 4; index++) {
    await openButtons(page).nth(index).click();
    await expect(intro(page)).toHaveCount(0);
    await page.getByRole("button", { name: "VHSlideについて" }).click();
    await expect(intro(page)).toBeVisible();
  }
});

test("the page navigation scrolls without changing the URL", async ({
  page,
}) => {
  await page.goto("/");
  await expect(intro(page)).toBeVisible();
  const url = page.url();
  const bar = await intro(page).locator(".intro-bar").boundingBox();
  for (const [name, id] of [
    ["はじめかた", "intro-steps"],
    ["できること", "intro-features"],
    ["画面のイメージ", "intro-screens"],
  ]) {
    await intro(page).getByRole("button", { name }).click();
    // The section starts right below the bar, or the page is at its end.
    await expect
      .poll(async () => {
        const box = await page.locator(`#${id}`).boundingBox();
        const left = await intro(page).evaluate(
          (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
        );
        const gap = box!.y - bar!.height;
        return Math.abs(gap) <= 2 || (left <= 1 && gap > 0);
      })
      .toBe(true);
    expect((await intro(page).locator(".intro-bar").boundingBox())!.y).toBe(0);
    expect(page.url()).toBe(url);
  }
});

test("the hero explains both directions, and its glow respects reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  await expect(intro(page).getByRole("heading", { level: 1 })).toHaveText(
    "授業のスライドを、みんなで作る・集める・発表する。",
  );
  const map = intro(page).getByRole("figure", { name: /全体マップのイメージ/ });
  await expect(map).toContainText("よこは「くわしい説明」");
  await expect(map).toContainText("たては「次の話題」");
  const current = map.locator(".is-current");
  await expect(current).toHaveCount(1);
  await expect(current).toHaveCSS("animation-name", "intro-map-glow");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(current).toHaveCSS("animation-name", "none");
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
  ["laptop", 1024, 768],
  ["narrow", 761, 900],
  ["phone", 390, 844],
  ["small-phone", 320, 640],
] as const)
  test(`the page fits a ${name} width`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(intro(page)).toBeVisible();
    expect(
      await intro(page).evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
    // The bar must not push its own content out of the window either.
    const open = (await openButtons(page).first().boundingBox())!;
    expect(open.x + open.width).toBeLessThanOrEqual(width);
    await expect(intro(page).getByRole("navigation")).toHaveCount(
      width > 760 ? 1 : 0,
    );
    const directory = process.env.INTRO_EVIDENCE_DIR;
    if (!directory || info.project.name !== "cloud-desktop") return;
    // Grow the window to the page's length so one picture holds all of it.
    const full = await intro(page).evaluate((el) => el.scrollHeight);
    await page.setViewportSize({ width, height: full });
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${directory}/intro-${name}.png` });
    await intro(page)
      .locator(".intro-hero")
      .screenshot({ path: `${directory}/intro-${name}-hero.png` });
    await page.setViewportSize({ width, height });
    await openButtons(page).first().click();
    await page.screenshot({ path: `${directory}/app-${name}.png` });
  });
