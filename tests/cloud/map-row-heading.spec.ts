import { test, expect } from "@playwright/test";
import { scopeFixture } from "../support/scopeCloud";

// Regression (0.204.2): the 0.202.0 axis controls (number button + drag grip)
// stacked above the vertical row heading and, together with the legacy
// 62px top margin on the number, squeezed the heading to a couple of
// characters. The heading must show typical labels in full.
test("map row headings show their full label under the number button", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-row-heading`);
  await expect(page.locator(".slide-card")).toHaveCount(9);
  const labels = ["はじめに", "手順", "作業のようす"];
  for (let i = 0; i < labels.length; i++) {
    const box = page.getByLabel(`行${i + 1}の見出し`);
    await box.click();
    await box.fill(labels[i]);
    await box.blur();
  }
  const fits = await page.evaluate(() => {
    const heads = [
      ...document.querySelectorAll<HTMLTextAreaElement>(
        ".row-axis .map-heading-input.vertical",
      ),
    ].slice(0, 3);
    return heads.map((h) => h.scrollHeight <= h.clientHeight + 1);
  });
  expect(fits).toEqual([true, true, true]);
});
