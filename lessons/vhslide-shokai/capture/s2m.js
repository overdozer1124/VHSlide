const { chromium, H, ctx, room } = require('./lib');
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('assign-id.txt','utf8').trim();
  for (const n of ['aoki','ito','endo','oka','kato']) { const p = await ctx(b, n); await room(p, id); await p.context().close(); }
  const t = await ctx(b, 'sensei', { width: 1280, height: 860 });
  await room(t, id);
  for (let i = 0; i < 2; i++) { await t.getByRole('button', { name: /縮小/ }).first().click().catch(()=>{}); await t.waitForTimeout(500); }
  await t.screenshot({ path: 'c-as-tmap.png' });
  await b.close();
})();
