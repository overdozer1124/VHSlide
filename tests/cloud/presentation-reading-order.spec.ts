import { test, expect, type Page } from "@playwright/test";
import { scopeFixture } from "../support/scopeCloud";

// 0.211.0: stepping forward at the end of a row wraps to the head of
// the next row, and stepping back at a row's head returns to the tail
// of the row above (reading order). The scope fixture is a full 3x3
// grid: ページ1.1 1.2 1.3 / 2.1 2.2 2.3 / 3.1 3.2 3.3.
async function caption(page: Page) {
  return (await page.locator(".present-caption").textContent()) ?? "";
}

test("presentation steps through the grid in reading order", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-reading-order`);
  await page.getByRole("button", { name: "発表する", exact: true }).click();
  await expect(page.locator(".present-mode")).toBeVisible();
  expect(await caption(page)).toContain("ページ1.1");

  const forward = [
    "ページ1.2",
    "ページ1.3",
    "ページ2.1",
    "ページ2.2",
    "ページ2.3",
    "ページ3.1",
    "ページ3.2",
    "ページ3.3",
  ];
  for (const title of forward) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".present-caption")).toContainText(title);
  }
  // The last page of the last row has no next page.
  await page.keyboard.press("ArrowRight");
  expect(await caption(page)).toContain("ページ3.3");

  const back = [
    "ページ3.2",
    "ページ3.1",
    "ページ2.3",
    "ページ2.2",
    "ページ2.1",
    "ページ1.3",
    "ページ1.2",
    "ページ1.1",
  ];
  for (const title of back) {
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".present-caption")).toContainText(title);
  }
  // The first page of the first row has no previous page.
  await page.keyboard.press("ArrowLeft");
  expect(await caption(page)).toContain("ページ1.1");
});
