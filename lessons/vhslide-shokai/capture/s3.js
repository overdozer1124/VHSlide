const { chromium, H, ctx, openDeck, present } = require('./lib');
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch();
  const VP = { width: 1280, height: 800 };
  const t = await ctx(b, 'sensei', VP);
  const zoom = async (n) => { for (let i = 0; i < n; i++) { await t.getByRole('button', { name: /縮小/ }).first().click().catch(()=>{}); await t.waitForTimeout(400); } };
  await step('kokugo', async () => { await openDeck(t, '/home/user/VHSlide/lessons/kokugo-koji/今に生きる言葉.vhslide.json', 'kokugo'); await t.addStyleTag({ content: '.toast{display:none!important}' }); await zoom(2); await t.waitForTimeout(800); await t.screenshot({ path: 'c-kokugo-map.png' }); });
  await step('buton', async () => { await openDeck(t, '/home/user/VHSlide/lessons/katei-buton/ほっこりTheぶ〜トン.vhslide.json', 'buton'); await t.addStyleTag({ content: '.toast{display:none!important}' }); await zoom(3); await t.waitForTimeout(800); await t.screenshot({ path: 'c-buton-map.png' }); });
  await step('tejun', async () => { await present(t, '2.1'); await t.screenshot({ path: 'c-buton-tejun.png' }); await t.keyboard.press('ArrowRight'); await t.waitForTimeout(1200); await t.mouse.move(5,400); await t.screenshot({ path: 'c-buton-plan.png' }); await t.keyboard.press('ArrowDown'); await t.waitForTimeout(1200); await t.mouse.move(5,400); await t.screenshot({ path: 'c-buton-down.png' }); await t.keyboard.press('Escape'); await t.waitForTimeout(800); });
  await step('k6', async () => { await present(t, '6.1'); await t.screenshot({ path: 'c-buton-k4.png' }); await t.keyboard.press('Escape'); await t.waitForTimeout(800); });
  await step('spec', async () => {
    await t.goto('/'); await t.locator('.thumbnail').first().waitFor(); await t.waitForTimeout(800);
    await t.getByRole('button', { name: 'ファイル', exact: true }).click(); await t.waitForTimeout(500);
    await t.screenshot({ path: 'c-filemenu.png' });
    await t.getByRole('menuitem', { name: /^教材スペックから作る/ }).click(); await t.waitForTimeout(1200);
    await t.screenshot({ path: 'c-spec.png' });
    console.log((await t.getByRole('dialog').first().innerText()).slice(0, 900));
  });
  await b.close();
})();
