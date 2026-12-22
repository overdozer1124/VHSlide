const { chromium, rec, glide, done, mark, calm } = require('./vlib');
const { present, room } = require('./lib');
const fs = require('fs'); const T = JSON.parse(fs.readFileSync('marks.json'));
(async () => {
  const b = await chromium.launch(); const id = fs.readFileSync('buton-id.txt','utf8').trim();
  const p = await rec(b, 'ito', 'raw');
  await room(p, id); await calm(p); await present(p, '4.2'); await p.waitForTimeout(2500);
  const f = p.frameLocator('iframe').first();
  const s = mark(p);
  const btn = async (name) => glide(p, f.getByRole('button', { name, exact: true }).first(), { steps: 25, pause: 650 });
  await btn('パンダ'); await btn('ネコ');
  const sl = f.locator('input[type=range]');
  console.log('sliders', await sl.count());
  const drag = async (i, frac) => { const bb = await sl.nth(i).boundingBox(); const y = bb.y + bb.height / 2;
    const cur = await sl.nth(i).evaluate(e => (e.value - e.min) / (e.max - e.min));
    await glide(p, [bb.x + bb.width * cur, y], { click: false, steps: 20, pause: 200 });
    await p.mouse.down(); await p.mouse.move(bb.x + bb.width * frac, y, { steps: 25 }); await p.mouse.up(); await p.waitForTimeout(500); };
  await drag(0, 0.8); await drag(2, 0.75);
  await btn('笑顔'); await btn('ほっぺ');
  await p.waitForTimeout(800);
  const save = f.getByRole('button', { name: /保存|回答/ });
  console.log('save buttons', await save.count());
  if (await save.count()) { await glide(p, save.first(), { steps: 25, pause: 1200 }); }
  await p.waitForTimeout(1200);
  T.app = [s, mark(p)]; await done(p, 'clip-app.webm');
  fs.writeFileSync('marks.json', JSON.stringify(T, null, 1)); await b.close();
})();
