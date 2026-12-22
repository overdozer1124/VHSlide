// Save a deck to cloud as sensei, invite students, open worksheets. Exports helpers.
const { chromium, H, ctx, openDeck } = require('./lib');
const STU = ['aoki','ito','ueda','endo','oka','kato','kimura','kubo','sato','suzuki','tanaka','nakamura'];
async function saveDeck(t, file, tag) {
  await openDeck(t, file, tag);
  await t.getByRole('button', { name: 'クラウド', exact: true }).click();
  await t.getByRole('button', { name: 'この作品をクラウドに保存' }).click();
  await t.waitForURL(/room=/); await t.waitForTimeout(2500);
  await t.keyboard.press('Escape');
  return new URL(t.url()).searchParams.get('room');
}
async function invite(b, t, id, names) {
  const inv = await t.request.post(`/api/decks/${id}/invite`, { headers: H });
  const token = new URL((await inv.json()).url).searchParams.get('join');
  const pages = {};
  for (const n of names) {
    const p = await ctx(b, n);
    const d = await (await p.request.post(`/api/invites/${token}/accept`, { headers: H })).json();
    if (d.requestId) await t.request.post(`/api/decks/${id}/join-requests/approve`, { headers: H, data: { requestIds: [d.requestId] } });
    pages[n] = p;
  }
  return pages;
}
async function sheets(t, id) { return (await (await t.request.get(`/api/decks/${id}/worksheets`)).json()).worksheets; }
async function answer(p, id, wid, values) {
  const r = await p.request.post(`/api/decks/${id}/worksheets/${wid}/answer`, { headers: H, data: { patch: true, values } });
  if (r.status() !== 200) console.log('answer fail', r.status(), await r.text());
}
module.exports = { STU, saveDeck, invite, sheets, answer };
