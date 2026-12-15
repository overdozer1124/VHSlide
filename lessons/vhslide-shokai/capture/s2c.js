const { chromium, H, ctx, room } = require('./lib');
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('assign-id.txt','utf8').trim();
  const VP = { width: 1280, height: 800 };
  const t = await ctx(b, 'sensei', VP);
  await step('tmap', async () => { await room(t, id); await t.screenshot({ path: 'c-as-tmap.png' }); });
  await step('guest-assigned', async () => {
    await t.getByRole('button', { name: '授業コンソール' }).click(); await t.waitForTimeout(1500);
    const sel = t.getByLabel('ゲストの表示範囲'); console.log(await sel.locator('option').allInnerTexts());
    await sel.selectOption('assigned'); await t.waitForTimeout(1500);
    await t.screenshot({ path: 'c-as-console.png' });
    await t.getByRole('button', { name: '閉じる', exact: true }).first().click(); await t.waitForTimeout(800);
  });
  const s = await ctx(b, 'ueda', VP);
  await step('smap', async () => { await room(s, id); await s.screenshot({ path: 'c-as-smap.png' }); });
  await step('sedit', async () => { await s.locator('.thumbnail').first().click(); await s.waitForTimeout(2000); await s.screenshot({ path: 'c-as-sedit.png' }); });
  await b.close();
})();
