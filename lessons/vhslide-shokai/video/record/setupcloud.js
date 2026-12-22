const { chromium, ctx } = require('./lib');
const { STU, saveDeck, invite, sheets } = require('./setup');
const { H } = require('./lib');
(async () => { const b = await chromium.launch(); const t = await ctx(b, 'sensei');
 const id = await saveDeck(t, '/home/user/VHSlide/lessons/katei-ifuku-sentaku/衣服計画と必要な衣服の選択①.vhslide.json', 'ifuku');
 await invite(b, t, id, STU);
 const w = (await sheets(t, id))[0];
 if (w.status !== 'open') await t.request.post(`/api/decks/${id}/worksheets/${w.id}/status`, { headers: H, data: { status: 'open' } });
 require('fs').writeFileSync('ifuku-id.txt', id); console.log(id, w.id); await b.close(); })();
