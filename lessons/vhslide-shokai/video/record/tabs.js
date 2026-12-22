const { chromium, rec, glide, done, mark, calm } = require('./vlib');
const { room } = require('./lib');
const fs = require('fs'); const T = JSON.parse(fs.readFileSync('marks.json'));
(async () => {
  const b = await chromium.launch(); const id = fs.readFileSync('ifuku-id.txt','utf8').trim();
  const t = await rec(b, 'sensei', 'raw');
  await room(t, id); await calm(t);
  await t.getByRole('button', { name: '授業コンソール' }).click(); await t.waitForTimeout(1800);
  const con = t.getByRole('region', { name: '授業コンソール' });
  await con.getByText(/回答\d+人/).first().click(); await t.waitForTimeout(1500);
  await t.mouse.move(700, 400);
  const tab = n => con.getByRole('tab', { name: n });
  // tabs
  let s = mark(t); await t.waitForTimeout(600);
  await glide(t, tab('回答一覧'), { steps: 25, pause: 2200 });
  await glide(t, con.getByRole('button', { name: /CSV/ }).first(), { click: false, steps: 25, pause: 1200 });
  await glide(t, tab('学びの記録'), { steps: 25, pause: 2200 });
  const st = con.getByRole('tab', { name: '回答状況' });
  if (await st.count()) await glide(t, st.first(), { steps: 25, pause: 2400 });
  T.tabs = [s, mark(t)];
  // share
  await tab('生徒のスライド').click(); await t.waitForTimeout(1500);
  await t.mouse.move(700, 500, { steps: 10 });
  s = mark(t); await t.waitForTimeout(800);
  const nm = con.getByText(/氏名を表示/).first();
  if (await nm.count()) await glide(t, nm, { steps: 25, pause: 700 });
  await glide(t, t.getByRole('button', { name: 'このスライドの回答を全員に共有' }), { steps: 25, pause: 1800 });
  const op = t.getByRole('button', { name: '共有された回答を開く' });
  if (await op.count()) { await glide(t, op.first(), { steps: 25, pause: 2500 }); }
  await t.waitForTimeout(1500);
  T.share = [s, mark(t)];
  await done(t, 'clip-tabs.webm');
  fs.writeFileSync('marks.json', JSON.stringify(T, null, 1)); await b.close();
})();
