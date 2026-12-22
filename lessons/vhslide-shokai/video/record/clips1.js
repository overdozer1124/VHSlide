const { chromium, rec, glide, done, mark, calm } = require('./vlib');
const { openDeck, present } = require('./lib');
const fs = require('fs'); const T = fs.existsSync('marks.json') ? JSON.parse(fs.readFileSync('marks.json')) : {};
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch();
  if (process.argv.includes('map')) await step('map', async () => {
    const p = await rec(b, 'sensei', 'raw');
    await openDeck(p, '/home/user/VHSlide/lessons/kokugo-koji/今に生きる言葉.vhslide.json', 'kokugo'); await calm(p);
    await p.getByRole('button', { name: /縮小/ }).first().click(); await p.waitForTimeout(800);
    await p.mouse.move(720, 700); const s = mark(p); await p.waitForTimeout(800);
    const cards = p.locator('.slide-card');
    for (const i of [0, 3, 6]) { await glide(p, cards.nth(i).locator('.thumbnail').first(), { click: false, steps: 30, pause: 500 }); }
    await glide(p, cards.nth(9).locator('.thumbnail').first(), { click: false, steps: 30, pause: 500 });
    await glide(p, cards.nth(12).locator('.thumbnail').first(), { click: false, steps: 30, pause: 500 });
    await glide(p, cards.nth(4).locator('.thumbnail').first(), { click: false, steps: 30, pause: 400 });
    await p.locator('.slide-card').nth(4).locator('.thumbnail').first().dblclick().catch(() => {}); await p.waitForTimeout(2500);
    await p.mouse.move(700, 450, { steps: 20 }); await p.waitForTimeout(2500);
    T.map = [s, mark(p)]; await done(p, 'clip-map.webm');
  });
  if (process.argv.includes('sheet')) await step('sheet', async () => {
    const p = await rec(b, 'sensei', 'raw');
    await openDeck(p, '/tmp/claude-0/s/275691767191/scratchpad/sheet/sheets.json', 'sheets'); await calm(p);
    await p.mouse.move(720, 500); const s = mark(p); await p.waitForTimeout(1200);
    for (const name of ['家庭 ぶ〜トン（自由進度）', '技術 椅子の製作（自由進度）', '家庭 6つの食品群']) {
      await glide(p, p.getByRole('tab', { name }), { steps: 30, pause: 600 }); await p.waitForTimeout(1600);
    }
    await glide(p, p.getByRole('tab', { name: /国語/ }), { steps: 30, pause: 600 }); await p.waitForTimeout(1800);
    T.sheet = [s, mark(p)]; await done(p, 'clip-sheet.webm');
  });
  if (process.argv.includes('tejun')) await step('tejun', async () => {
    const p = await rec(b, 'sensei', 'raw');
    await openDeck(p, '/home/user/VHSlide/lessons/katei-buton/ほっこりTheぶ〜トン.vhslide.json', 'buton'); await calm(p);
    await present(p, '2.1'); const s = mark(p); await p.waitForTimeout(1000);
    const boxes = p.getByRole('checkbox');
    console.log('checkboxes', await boxes.count());
    await glide(p, boxes.nth(0), { steps: 30, pause: 600 });
    await glide(p, boxes.nth(1), { steps: 25, pause: 600 });
    await glide(p, p.getByText('③ 耳を作る').first(), { steps: 30, pause: 500 }); await p.waitForTimeout(2200);
    await p.mouse.move(700, 400, { steps: 15 }); await p.waitForTimeout(800);
    await glide(p, p.getByText('手順マップへ').first(), { steps: 30, pause: 500 }); await p.waitForTimeout(1800);
    T.tejun = [s, mark(p)]; await done(p, 'clip-tejun.webm');
  });
  fs.writeFileSync('marks.json', JSON.stringify(T, null, 1)); await b.close();
})();
