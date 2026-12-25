import { test, expect } from "@playwright/test";
import { scopeFixture } from "../support/scopeCloud";

// Overall map: the editor's page/row menu is available on the map too, and
// clicking a row/column number selects the whole axis (Excel-style) so it
// can be deleted with the Delete key.
test("map axis selection, header menus and menu parity with the editor", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-axis-host`);
  await expect(page.locator(".slide-card")).toHaveCount(9);

  // The page menu on the map carries the row section and the column delete,
  // exactly like the editor's page list.
  await page.locator(".slide-card").first().click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(
    menu.getByRole("menuitem", { name: "この段をまとめて複製" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "この列を削除（全行）" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // Right-clicking a column heading opens the menu for that column.
  await page.locator(".column-heading").nth(1).click({ button: "right" });
  await expect(page.getByRole("menu")).toContainText("2列目");
  await expect(
    page
      .getByRole("menu")
      .getByRole("menuitem", { name: "この列を削除（全行）" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Clicking a column number selects the whole column; Delete removes it
  // after a confirmation step, and the right-hand columns shift left.
  await page.getByRole("button", { name: "2列目を選択", exact: true }).click();
  await expect(page.locator(".map-axis-bar")).toContainText("2列目を選択中");
  await expect(
    page.locator('.column-heading[data-axis-selected="true"]'),
  ).toHaveCount(1);
  await page.keyboard.press("Delete");
  await expect(page.locator(".map-axis-bar")).toContainText(
    "選択した1列を削除します",
  );
  await page
    .getByRole("button", { name: "この1列を削除する", exact: true })
    .click();
  await expect(page.locator(".slide-card")).toHaveCount(6);
  await expect(
    page.locator('[data-page-id="p20"] .page-number'),
  ).toHaveText("1.2");

  // Row selection: Shift+click extends the range, Esc clears it.
  await page.getByRole("button", { name: "1行目を選択", exact: true }).click();
  await expect(page.locator(".map-axis-bar")).toContainText("1行目を選択中");
  await page
    .getByRole("button", { name: "2行目を選択", exact: true })
    .click({ modifiers: ["Shift"] });
  await expect(page.locator(".map-axis-bar")).toContainText(
    "1・2行目を選択中",
  );
  await expect(
    page.locator('.row-axis[data-axis-selected="true"]'),
  ).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".map-axis-bar")).toHaveCount(0);
  await expect(page.locator(".slide-card")).toHaveCount(6);
});
