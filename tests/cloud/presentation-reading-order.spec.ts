import { test, expect, type Page } from "@playwright/test";
import { scopeFixture } from "../support/scopeCloud";

// 0.211.0: stepping forward at the end of a row wraps to the head of
// the next row, and stepping back at a row's head returns to the tail
// of the row above (reading order). 0.212.0: the ends loop (last ->
// first, first -> last), and the editor's arrow keys move the same
// way. The scope fixture is a full 3x3 grid:
// ページ1.1 1.2 1.3 / 2.1 2.2 2.3 / 3.1 3.2 3.3.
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
  // The last page loops back to the first page (0.212.0).
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".present-caption")).toContainText("ページ1.1");
  // And the first page's previous is the last page.
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".present-caption")).toContainText("ページ3.3");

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
});

test("the editor pages through slides in the same reading order", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-reading-order-editor`);
  await page
    .getByRole("button", { name: "ページを編集", exact: true })
    .click();
  await expect(page.locator(".editor-workspace")).toBeVisible();
  // The header's page position names the one current slide (the pager
  // keeps neighbours mounted, so slide texts alone cannot prove the
  // move). Nothing selected: the arrow keys page through the slides.
  const position = page.locator(".canvas-page-position");
  await expect(position).toHaveText("1.1 / 16:9");
  const steps: [string, string][] = [
    ["ArrowRight", "1.2 / 16:9"],
    ["ArrowRight", "1.3 / 16:9"],
    ["ArrowRight", "2.1 / 16:9"],
    ["ArrowRight", "2.2 / 16:9"],
    ["ArrowRight", "2.3 / 16:9"],
    ["ArrowRight", "3.1 / 16:9"],
    ["ArrowRight", "3.2 / 16:9"],
    ["ArrowRight", "3.3 / 16:9"],
    ["ArrowRight", "1.1 / 16:9"],
    ["ArrowLeft", "3.3 / 16:9"],
    ["ArrowLeft", "3.2 / 16:9"],
  ];
  for (const [key, text] of steps) {
    await page.keyboard.press(key);
    await expect(position).toHaveText(text);
  }
});
