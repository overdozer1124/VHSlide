const { chromium, ctx, openDeck, present } = require('./lib');
const L = '/home/user/VHSlide/lessons/';
const D = [['kokugo-koji/今に生きる言葉','k1'],['katei-buton/ほっこりTheぶ〜トン','k2'],['katei-kondate/バランスの良い献立作り','k3'],['gijutsu-isu/技術の見方・考え方を育てる椅子','k4'],['katei-shokuhingun/6つの食品群と食品群別摂取量の目安','k5'],['katei-sentaku/衣服の手入れ②衣服の洗濯と保管①','k6']];
(async () => {
  const b = await chromium.launch();
  const t = await ctx(b, 'sensei', { width: 1280, height: 720 });
  for (const [f, n] of D) {
    try { await openDeck(t, L + f + '.vhslide.json', n); await t.addStyleTag({ content: '.toast,[role=status]{display:none!important}' }); await present(t); await t.screenshot({ path: 'deck-' + n + '.png' }); await t.keyboard.press('Escape'); await t.waitForTimeout(600); console.log('ok', n); }
    catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); }
  }
  await b.close();
})();
