const { chromium, ctx, openDeck } = require('./lib.js');
const S = '/tmp/claude-0/s/275691767191/scratchpad/sheet/';
(async () => {
  const b = await chromium.launch(); const p = await ctx(b, 'sensei', { width: 1600, height: 1000 });
  await openDeck(p, S + 'sheets.json', 'sheets');
  await p.addStyleTag({ content: '.toast,[role=status]{display:none!important}' });
  await p.waitForTimeout(800); await p.screenshot({ path: S + 'k.png' });
  await p.getByRole('tab', { name: '家庭 ぶ〜トン（自由進度）' }).click(); await p.waitForTimeout(1500);
  await p.screenshot({ path: S + 'b.png' });
  await p.getByRole('tab', { name: '技術 椅子の製作（自由進度）' }).click(); await p.waitForTimeout(1500);
  await p.screenshot({ path: S + 'i.png' });
  await b.close();
})();
