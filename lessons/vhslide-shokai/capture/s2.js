const { chromium, H, ctx, room } = require('./lib');
(async () => {
  const b = await chromium.launch();
  const t = await ctx(b, 'sensei');
  const deck = JSON.parse(require('fs').readFileSync('assign-deck.json','utf8'));
  const r = await t.request.post('/api/decks', { headers: H, data: deck });
  console.log('create', r.status(), r.status()!==201 ? await r.text() : ''); const { id } = await r.json(); require('fs').writeFileSync('assign-id.txt', id);
  const STU=['aoki','ito','ueda','endo','oka','kato'];
  const rec = STU.map((n,k) => ({ email: `${n}@example.test`, access: { mode: 'scoped', comment: true, rows: [{ sheetId: 'main', index: k }], columns: [], slides: [] } }));
  const rr = await t.request.post(`/api/decks/${id}/recipients`, { headers: H, data: { recipients: rec } });
  console.log('recipients', rr.status(), (await rr.text()).slice(0,200));
  await b.close();
})();
