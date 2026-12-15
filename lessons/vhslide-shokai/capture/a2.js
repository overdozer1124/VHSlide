const { chromium, H, ctx } = require('./lib');
const { STU, saveDeck, invite, sheets, answer } = require('./setup');
(async () => {
  const b = await chromium.launch();
  const t = await ctx(b, 'sensei');
  const id = await saveDeck(t, '/home/user/VHSlide/lessons/katei-ifuku-sentaku/衣服計画と必要な衣服の選択①.vhslide.json', 'ifuku');
  console.log('deck', id);
  const ps = await invite(b, t, id, STU);
  const ws = await sheets(t, id); const w = ws[0];
  console.log(w.id, w.status, Object.keys(w));
  if (w.status !== 'open') console.log((await t.request.post(`/api/decks/${id}/worksheets/${w.id}/status`, { headers: H, data: { status: 'open' } })).status());
  const opts = w.fields[0].options;
  const picks = [[1,2,5],[0,4,5],[1,5],[2,3,5],[0,1,4],[1,2,6],[4,7],[1,5,6],[2,5],[0,1,5],[1,3,5],[2,4,5]];
  const reasons = ['お小遣いで買うので、まず値段を見る','好きな色とデザインだと毎日着たくなる','サイズが合わないと結局着なくなった','部活で毎日洗うので、洗いやすさが大事','友だちと同じ流行の服がほしかった','動きやすさと値段のバランスで選ぶ','人気のブランドだと安心だから','試着して、大きすぎないか確かめた','肌に当たる素材がちくちくするのは苦手','安くても色が気に入らないと着ない','すぐ洗えて乾く服が便利','サイズと着心地をいちばんに見る'];
  const q3 = [0,1,1,0,2,1,0,1,1,2,1,0], q4=[0,0,1,0,0,1,0,0,1,0,0,1];
  for (const [k, n] of STU.entries()) {
    await answer(ps[n], id, w.id, { q1: picks[k].map(i => opts[i]), 'q1:reason': reasons[k], q3: [w.fields[2].options[q3[k]]], q4: [w.fields[3].options[q4[k]]] });
  }
  const after = await sheets(t, id);
  console.log(JSON.stringify(after[0]).slice(0, 300));
  require('fs').writeFileSync('ifuku-id.txt', id);
  await b.close();
})();
