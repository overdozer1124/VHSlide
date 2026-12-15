const { chromium, H, ctx, present, room } = require('./lib');
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const VP = { width: 1280, height: 800 };
  const s = await ctx(b, 'aoki', VP);
  await step('skip1', async () => { return; await room(s, id); await present(s, '衣服を買うとき、何を基準にしてきた？'); await s.screenshot({ path: 'c-stu-q1.png' }); });
  await step('skip2', async () => { return; await s.keyboard.press('ArrowRight'); await s.waitForTimeout(1200); await s.mouse.move(5, 400); await s.screenshot({ path: 'c-stu-order.png' }); });
  await step('stu-y', async () => { await s.keyboard.press('Escape'); await room(s, id); await present(s, '2.7'); await s.screenshot({ path: 'c-stu-ychart.png' }); });
  const t = await ctx(b, 'sensei', VP);
  await step('follow', async () => {
    await room(t, id);
    await room(s, id);
    await present(t, '1.16');
    await t.getByRole('button', { name: '全員を集合' }).click(); await t.waitForTimeout(2500);
    await t.mouse.move(5, 400); await t.screenshot({ path: 'c-t-follow.png' });
    await s.waitForTimeout(2500); await s.screenshot({ path: 'c-stu-follow.png' });
    console.log((await s.locator('body').innerText()).slice(0,300).replace(/\n/g,' / '));
  });
  await b.close();
})();
