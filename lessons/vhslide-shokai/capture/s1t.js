const { chromium, H, ctx } = require('./lib');
const { STU } = require('./setup');
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const t = await ctx(b, 'sensei');
  await t.goto('/?room=' + id); await t.locator('.thumbnail').first().waitFor(); await t.waitForTimeout(2000);
  const cr = await t.request.post(`/api/decks/${id}/thinking`, { headers: H, data: { template: 'ychart', unit: 'individual', definition: { title: '捨てられる衣服の山から考えよう', cardColors: [] } } });
  const tid = (await cr.json()).createdId; console.log('tool', tid);
  await t.request.post(`/api/decks/${id}/thinking/${tid}/status`, { headers: H, data: { status: 'open' } });
  await t.getByRole('button', { name: '捨てられる衣服の山の下に詳しいページを追加' }).click(); await t.waitForTimeout(1500);
  await t.screenshot({ path: 's1t-a.png' });
  await t.getByRole('button', { name: 'フォーム', exact: true }).click(); await t.waitForTimeout(800);
  const panel = t.locator('.activity-panel');
  await panel.getByRole('tab', { name: '思考ツール' }).click(); await t.waitForTimeout(800);
  await t.screenshot({ path: 's1t-b.png' });
  await panel.locator('.thinking-tool-card', { hasText: '捨てられる衣服の山から' }).getByRole('button', { name: 'スライドに配置' }).click();
  await t.locator('.slide-thinking.is-interactive').waitFor({ timeout: 15000 }); await t.waitForTimeout(1500);
  await t.screenshot({ path: 's1t-c.png' });
  const C = {
    a: [['まだ着られそうな服が多い','タグが付いたままの服がある','同じような服がたくさん'],['きれいな服も捨てられている','色あせた服が多い'],['山がとても高い','ブランドの服もある']],
    b: [['年間に大量の服が捨てられる','リサイクルされるのは一部'],['買ってすぐ着なくなる人が多い'],['燃やすとCO2が出る','安い服がすぐ捨てられる']],
    c: [['もったいない','買う前によく考えたい'],['自分も着ていない服がある','少し胸が痛い'],['長く着られる服を選びたい']],
  };
  for (const [k, n] of STU.entries()) {
    const p = await ctx(b, n);
    for (const z of ['a','b','c']) for (const text of C[z][k % 3].slice(0, 2 + (k % 2))) {
      const r = await p.request.post(`/api/decks/${id}/thinking/${tid}/card`, { headers: H, data: { zone: z, text, color: '' } });
      if (r.status() !== 200) console.log('card', r.status(), await r.text());
    }
    await p.context().close();
  }
  require('fs').writeFileSync('ifuku-tool.txt', tid);
  await b.close();
})();
