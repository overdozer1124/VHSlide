const { chromium, H, ctx, present, room } = require('./lib');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const VP = { width: 1280, height: 800 };
  const id = fs.readFileSync('buton-id.txt','utf8').trim();
  const s = await ctx(b, 'ito', VP);
  await room(s, id); await present(s, '4.2'); await s.waitForTimeout(3000);
  const op = s.getByRole('button', { name: 'アプリを操作する' }); if (await op.count()) { await op.first().click(); await s.waitForTimeout(800); }
  const f = s.frameLocator('.slide-embed iframe').first();
  for (const n of ['クマ', '笑顔', 'ほっぺ']) await f.getByRole('button', { name: n, exact: true }).first().click().catch(e => console.log('miss', n));
  await s.waitForTimeout(1200); await s.mouse.move(5, 400);
  await s.screenshot({ path: 'c-app-stu.png' });
  await b.close();
})();
