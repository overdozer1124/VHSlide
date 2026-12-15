const { chromium, H, ctx, present, room } = require('./lib');
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const VP = { width: 1280, height: 800 };
  const s = await ctx(b, 'aoki', VP); await room(s, id); await s.locator('.thumbnail').first().click(); await s.waitForTimeout(1500);
  const t = await ctx(b, 'sensei', VP); await room(t, id);
  const box = t.getByPlaceholder('3.2').first(); await box.fill('1.16'); await box.press('Enter'); await t.waitForTimeout(1500);
  console.log('a'); await t.getByRole('button', { name: '発表する' }).first().click(); await t.waitForTimeout(1500);
  const d = t.getByRole('dialog').filter({ hasText: '表示チェック' }); if (await d.count()) { await d.getByRole('button', { name: 'このまま進む' }).click(); await t.waitForTimeout(800); }
  await t.screenshot({ path: 'dbg2.png' }); console.log('b', (await t.getByRole('button').evaluateAll(e=>e.map(x=>(x.getAttribute('aria-label')||x.innerText).trim()))).join(' | '));
  await t.getByRole('button', { name: '全員の画面を同期' }).click(); await t.waitForTimeout(2500);
  console.log('c');
  await t.mouse.move(5, 400); await t.screenshot({ path: 'c-t-follow.png' });
  for (let i=0;i<10;i++){ if (await s.locator('.host-follow-page').count()) break; await s.waitForTimeout(1000);} console.log('follow', await s.locator('.host-follow-page').count()); await s.waitForTimeout(1000); await s.screenshot({ path: 'c-stu-follow.png' });
  console.log((await s.locator('body').innerText()).slice(0,300).replace(/\n/g,' / '));
  await b.close();
})();
