const { chromium, H, ctx } = require('./lib');
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const t = await ctx(b, 'sensei');
  await t.goto('/?room=' + id); await t.locator('.thumbnail').first().waitFor(); await t.waitForTimeout(2000);
  await t.getByRole('button', { name: 'あたらしいページを編集' }).click(); await t.waitForTimeout(1800);
  console.log(await t.locator('text=/\\d+\\.\\d+ \\/ 16:9/').allInnerTexts());
  await t.getByRole('button', { name: 'フォーム', exact: true }).click(); await t.waitForTimeout(800);
  const panel = t.locator('.activity-panel');
  await panel.getByRole('tab', { name: '思考ツール' }).click(); await t.waitForTimeout(800);
  await panel.locator('.thinking-tool-card', { hasText: '捨てられる衣服の山から' }).getByRole('button', { name: 'スライドに配置' }).click();
  await t.waitForTimeout(2500);
  await t.screenshot({ path: 's1p-edit.png' });
  // student view
  const s = await ctx(b, 'aoki');
  await s.goto('/?room=' + id); await s.locator('.thumbnail').first().waitFor(); await s.waitForTimeout(2000);
  await s.getByRole('button', { name: /あたらしいページ/ }).first().click().catch(e => console.log('stu click', e.message.slice(0,80)));
  await s.waitForTimeout(2500);
  await s.screenshot({ path: 's1p-stu.png' });
  // console thinking tab
  await t.getByRole('button', { name: '授業コンソール' }).click(); await t.waitForTimeout(1500);
  const con = t.getByRole('region', { name: '授業コンソール' });
  await con.getByRole('tab', { name: '思考ツール' }).click(); await t.waitForTimeout(1500);
  const res = con.locator('.thinking-results');
  await res.getByRole('tab', { name: '生徒ごと' }).click().catch(()=>{}); await t.waitForTimeout(1500);
  await t.screenshot({ path: 's1p-gal.png' });
  await res.getByRole('tab').allInnerTexts().then(x => console.log(x));
  await b.close();
})();
