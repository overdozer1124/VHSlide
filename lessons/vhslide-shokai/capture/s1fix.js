const { chromium, H, ctx } = require('./lib');
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const t = await ctx(b, 'sensei');
  await t.goto('/?room=' + id); await t.locator('.thumbnail').first().waitFor(); await t.waitForTimeout(2000);
  await t.getByRole('button', { name: /^6.衣服計画と.*選択①を編集$/ }).first().click(); await t.waitForTimeout(2000);
  await t.mouse.click(1000 / 1.5 * 1.0 + 0, 0); // noop
  await t.mouse.click(1100 / 1.5, 432 / 1.5); await t.waitForTimeout(600);
  await t.screenshot({ path: 's1fix-sel.png' });
  await t.keyboard.press('Delete'); await t.waitForTimeout(1500);
  await t.screenshot({ path: 's1fix-del.png' });
  await b.close();
})();
