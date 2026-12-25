import { test, expect } from "@playwright/test";
import { scopeFixture } from "../support/scopeCloud";

// Regression (0.204.2/0.204.3): the 0.202.0 axis controls (number button +
// drag grip) stacked above the vertical row heading and squeezed it, and a
// single non-wrapping vertical column could not hold real-world labels.
// The heading rail is wider now and long labels wrap into a second column,
// so the labels teachers actually use must fit in full.
test("map row headings show long labels in full", async ({ page }, info) => {
  await scopeFixture(page, `${info.project.name}-row-heading`);
  await expect(page.locator(".slide-card")).toHaveCount(9);
  const labels = ["作業1 けがき・切断", "作業5 脚材Bの穴（選択）", "作業11 かんながけ"];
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
    return heads.map(
      (h) =>
        h.clientWidth >= 70 &&
        h.scrollHeight <= h.clientHeight + 1 &&
        h.scrollWidth <= h.clientWidth + 1,
    );
  });
  expect(fits).toEqual([true, true, true]);
});
