const { chromium, rec, glide, done, mark, calm, H } = require('./vlib');
const { ctx, room } = require('./lib');
const { STU, sheets, answer } = require('./setup');
const fs = require('fs'); const T = JSON.parse(fs.readFileSync('marks.json'));
(async () => {
  const b = await chromium.launch(); const id = fs.readFileSync('ifuku-id.txt','utf8').trim();
  const stu = {}; for (const n of STU.slice(1)) stu[n] = await ctx(b, n);
  const t0 = await ctx(b, 'sensei'); const w = (await sheets(t0, id))[0];
  const picks = [[0,4,5],[1,5],[2,3,5],[0,1,4],[1,2,5],[4,7],[1,5,6],[2,5],[0,1,5],[1,3,5],[2,4,5]];
  const t = await rec(b, 'sensei', 'raw');
  await room(t, id); await calm(t);
  await t.getByRole('button', { name: '授業コンソール' }).click(); await t.waitForTimeout(1800);
  const con = t.getByRole('region', { name: '授業コンソール' });
  await con.getByText(/回答\d+人/).first().click(); await t.waitForTimeout(1200);
  await con.getByRole('tab', { name: '設問ごとの集計' }).click(); await t.waitForTimeout(1500);
  await t.mouse.move(900, 500);
  const s = mark(t); await t.waitForTimeout(1500);
  for (const [k, n] of STU.slice(1).entries()) { await answer(stu[n], id, w.id, { q1: picks[k] }); await t.waitForTimeout(1100); }
  await t.waitForTimeout(2500);
  T.agg = [s, mark(t)];
  // tabs clip continues in the same recording after the full answers are in
  await done(t, 'clip-agg.webm');
  fs.writeFileSync('marks.json', JSON.stringify(T, null, 1)); await b.close();
})();
