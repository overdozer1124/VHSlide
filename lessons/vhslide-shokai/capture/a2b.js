const { chromium, H, ctx } = require('./lib');
const { STU, sheets, answer } = require('./setup');
(async () => {
  const b = await chromium.launch();
  const t = await ctx(b, 'sensei');
  const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
  const w = (await sheets(t, id))[0];
  const opts = w.fields[0].options;
  const picks = [[1,2,5],[0,4,5],[1,5],[2,3,5],[0,1,4],[1,2,6],[4,7],[1,5,6],[2,5],[0,1,5],[1,3,5],[2,4,5]];
  const reasons = ['お小遣いで買うので、まず値段を見る','好きな色とデザインだと毎日着たくなる','サイズが合わないと結局着なくなった','部活で毎日洗うので、洗いやすさが大事','友だちと同じ流行の服がほしかった','動きやすさと値段のバランスで選ぶ','人気のブランドだと安心だから','試着して、大きすぎないか確かめた','肌に当たる素材がちくちくするのは苦手','安くても色が気に入らないと着ない','すぐ洗えて乾く服が便利','サイズと着心地をいちばんに見る'];
  const q3 = [0,1,1,0,2,1,0,1,1,2,1,0], q4=[0,0,1,0,0,1,0,0,1,0,0,1];
  const ord = (k) => { const pri=picks[k]; return [...pri, ...opts.map((_,i)=>i).filter(i=>!pri.includes(i))]; };
  for (const [k, n] of STU.entries()) {
    const p = await ctx(b, n);
    await answer(p, id, w.id, { q1: picks[k], 'q1:reason': reasons[k], q2: ord(k), q3: [q3[k]], q4: [q4[k]], 'q4:reason': q4[k]===0?'サイズを確かめずに買って、きつくて着なくなった':'少ない服を組み合わせて着回している' });
  }
  console.log('done', id);
  await b.close();
})();
