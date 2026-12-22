const { chromium, H, ctx } = require('./lib');
const { STU } = require('./setup');
(async () => { const b = await chromium.launch(); const t = await ctx(b, 'sensei');
 const id = require('fs').readFileSync('ifuku-id.txt','utf8').trim();
 const w = (await (await t.request.get(`/api/decks/${id}/worksheets`)).json()).worksheets[0];
 const F = Object.fromEntries(w.fields.map(f => [f.id, f]));
 const O = F.q1.options;
 const picks = [[1,2,5],[0,4,5],[1,5],[2,3,5],[0,1,4],[1,2,5],[4,7],[1,5,6],[2,5],[0,1,5],[1,3,5],[2,4,5]];
 const reasons = ['お小遣いで買うので、まず値段を見る','好きな色とデザインだと毎日着たくなる','サイズが合わないと結局着なくなった','部活で毎日洗うので、洗いやすさが大事','友だちと同じ流行の服がほしかった','動きやすさと値段のバランスで選ぶ','流行のデザインを着ると気分が上がる','試着してサイズと素材を確かめたい','着やすくてサイズが合う服を長く着たい','色と値段を見て、似合うかを考える','洗いやすくて値段が安い服がいい','デザインとサイズが合えば長く着られる'];
 const tops = [[1,5,2],[4,0,5],[5,1,2],[3,2,5],[7,0,4],[1,2,5],[4,7,0],[5,6,1],[2,5,3],[0,1,5],[3,1,5],[4,5,2]];
 const q7 = ['本当に必要な服かを考えてから買いたい','手持ちの服と組み合わせられるかを確かめる','長く着られる服を選ぶようにしたい','試着してサイズを確かめてから買う','安いからといってすぐに買わないようにする','着なくなった服はリサイクルに出したい','値段だけでなく素材や洗いやすさも見る','通信販売では返品の条件を必ず確認する','流行よりも自分に合う服を大切にする','買う前に衣服計画を立てたい','必要な服を家族と相談して決める','着ない服を減らして長く大切に着る'];
 const q8 = ['衣服計画を立てると無駄な買い物が減ると分かった','ダイヤモンドランキングで自分の基準がはっきりした','友だちと基準がちがっておもしろかった','通信販売の注意点が分かった','捨てられる服の量におどろいた','これからは長く着られる服を選びたい','価格より大事なことがあると気づいた','試着の大切さが分かった','自分の服を見直してみたい','計画的に買うことが環境にもよいと分かった','家族の服の買い方も聞いてみたい','着なくなった服の生かし方を考えたい'];
 for (const [k, n] of STU.entries()) {
   const p = await ctx(b, n);
   const order = [...tops[k], ...O.map((_, i) => i).filter(i => !tops[k].includes(i))];
   const v = { q1: picks[k], 'q1:reason': reasons[k], q2: order, q3: [[0,1,1,0,2,1,0,1,1,2,1,0][k]], q4: [[0,0,1,0,0,1,0,0,1,0,0,1][k]],
     q5: [k % 5 === 4 ? 1 : 0], q6: order, q7: q7[k], q8: q8[k], self1: [[0,1,0,0,1,0,2,0,1,0,1,0][k]], self2: [[1,0,0,1,1,0,1,0,0,1,0,0][k]], self3: [[0,0,1,0,2,1,0,0,1,0,0,1][k]] };
   const r = await p.request.post(`/api/decks/${id}/worksheets/${w.id}/answer`, { headers: H, data: { patch: true, values: v } });
   if (r.status() !== 200) console.log(n, r.status(), await r.text());
   await p.context().close();
 }
 console.log('done'); await b.close(); })();
