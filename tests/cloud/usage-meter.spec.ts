import { test, expect } from "@playwright/test";
import { scopeFixture } from "../support/scopeCloud";

test("cloud panel shows the photo storage meter outside the collapsed notice", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-usage-meter`);
  await page.getByRole("button", { name: "クラウド", exact: true }).click();
  const meter = page.locator(".cloud-usage");
  await expect(meter).toBeVisible();
  await expect(meter).toContainText("あなたの写真の保存容量");
  await expect(meter).toContainText("500MB");
  await expect(meter).toContainText("0%");
  await expect(
    page.getByRole("progressbar", { name: "写真の保存容量の使用割合" }),
  ).toHaveAttribute("aria-valuenow", "0");
  await expect(meter).toHaveAttribute("data-level", "ok");
  await expect(meter).not.toContainText("上限に近づいています");
});

test("the meter warns from 80 percent and reports a full quota", async ({
  page,
}, info) => {
  await page.route("**/api/usage", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        used: 450_000_000,
        limit: 500_000_000,
        totalUsed: 450_000_000,
        totalLimit: 5_000_000_000,
      }),
    });
  });
  await scopeFixture(page, `${info.project.name}-usage-warn`);
  await page.getByRole("button", { name: "クラウド", exact: true }).click();
  const meter = page.locator(".cloud-usage");
  await expect(meter).toHaveAttribute("data-level", "warn");
  await expect(meter).toContainText("90%");
  await expect(meter).toContainText("上限に近づいています");
  await page.unroute("**/api/usage");
  await page.route("**/api/usage", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        used: 500_000_000,
        limit: 500_000_000,
        totalUsed: 500_000_000,
        totalLimit: 5_000_000_000,
      }),
    });
  });
  // Reopening the panel refreshes the usage figures.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "クラウド", exact: true }).click();
  await expect(meter).toHaveAttribute("data-level", "full");
  await expect(meter).toContainText("上限に達しています");
});

test("the footer notice summary keeps a normal horizontal line", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-usage-footer`);
  await page.getByRole("button", { name: "クラウド", exact: true }).click();
  const summary = page.locator(".cloud-panel-footer details summary");
  await expect(summary).toBeVisible();
  const box = await summary.boundingBox();
  expect(box).not.toBeNull();
  // Regression (0.204.2): without flex-wrap the meter squeezed the details
  // into a one-character-wide column and the summary wrapped vertically.
  expect(box!.height).toBeLessThan(30);
  expect(box!.width).toBeGreaterThan(150);
});
