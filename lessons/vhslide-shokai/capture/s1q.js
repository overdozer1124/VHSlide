const { chromium, H, ctx, present, room } = require('./lib');
const { STU } = require('./setup');
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch();
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const VP = { width: 1280, height: 800 };
  const s = await ctx(b, 'aoki', VP);
  await step('stu-q1', async () => { await room(s, id); await present(s, '衣服を買うとき、何を基準にしてきた？を編集'); await s.screenshot({ path: 'c-stu-q1.png' }); });
  await step('stu-order-skip', async () => { await s.keyboard.press('ArrowRight'); await s.waitForTimeout(1200); await s.mouse.move(5, 400); await s.screenshot({ path: 'c-stu-order.png' }); });
  await step('stu-y', async () => { await s.keyboard.press('Escape'); await room(s, id); await present(s, 'あたらしいページを編集'); await s.screenshot({ path: 'c-stu-ychart.png' }); });
  const t = await ctx(b, 'sensei', VP);
  await step('share', async () => {
    await room(t, id);
    await t.getByRole('button', { name: '授業コンソール' }).click(); await t.waitForTimeout(1500);
    await t.getByText('回答12人').first().click(); await t.waitForTimeout(1500);
    await t.getByRole('button', { name: 'このスライドの回答を全員に共有' }).click(); await t.waitForTimeout(2000);
    await t.screenshot({ path: 'c-t-shared.png' });
  });
  await step('stu-shared', async () => { await room(s, id); await present(s, '衣服を買うとき、何を基準にしてきた？を編集'); await s.waitForTimeout(1500); await s.screenshot({ path: 'c-stu-shared.png' }); console.log((await s.locator('body').innerText()).slice(0,400).replace(/\n/g,' / ')); });
  await step('think-zone', async () => {
    const con = t.getByRole('region', { name: '授業コンソール' });
    await con.getByRole('tab', { name: '思考ツール' }).click(); await t.waitForTimeout(1500);
    const res = con.locator('.thinking-results');
    await res.getByRole('tab', { name: '区切りごと' }).click(); await t.waitForTimeout(1500);
    await t.screenshot({ path: 'c-t-think-zone.png' });
    await res.getByRole('tab', { name: '生徒ごと' }).click(); await t.waitForTimeout(1000);
    await res.locator('.thinking-thumb').nth(3).click(); await t.waitForTimeout(1500);
    await t.screenshot({ path: 'c-t-think-one.png' });
  });
  await step('follow', async () => {
    await t.getByRole('button', { name: 'コンソールを閉じる' }).click(); await t.waitForTimeout(800);
    await present(t, '店舗と通信販売を編集');
    await t.getByRole('button', { name: '全員を集合' }).click(); await t.waitForTimeout(2500);
    await t.mouse.move(5, 400); await t.screenshot({ path: 'c-t-follow.png' });
    await s.waitForTimeout(2500); await s.screenshot({ path: 'c-stu-follow.png' });
    console.log((await s.locator('body').innerText()).slice(0,300).replace(/\n/g,' / '));
  });
  await b.close();
})();
