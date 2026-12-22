const { chromium } = require('playwright');
const B = 'http://127.0.0.1:3187';
const H = { Origin: B };
async function ctx(browser, name, vp = { width: 1280, height: 800 }) {
  const c = await browser.newContext({ baseURL: B, viewport: vp, deviceScaleFactor: 1.5, locale: 'ja-JP' });
  const p = await c.newPage();
  await p.route('https://accounts.google.com/**', r => r.abort());
  const r = await p.request.post('/api/auth/google', { headers: H, data: { credential: name } });
  if (r.status() !== 200) throw new Error('login ' + name + ' ' + r.status());
  return p;
}
module.exports = { chromium, B, H, ctx };
const fs = require('fs');
async function openDeck(p, file, tag) {
  const a = __dirname + '/' + tag + '.json'; fs.copyFileSync(file, a);
  await p.goto('/'); await p.locator('.thumbnail').first().waitFor(); await p.waitForTimeout(800);
  await p.locator('input[type="file"][accept*=".json"]').first().setInputFiles(a);
  await p.waitForTimeout(2500);
}
module.exports.openDeck = openDeck;
async function present(p, editName) {
  if (editName) {
    const map = p.getByRole('button', { name: '全体マップへ' }); if (await map.count()) { await map.first().click(); await p.waitForTimeout(800); }
    if (/^\d+\.\d+$/.test(editName)) {
      const box = p.getByPlaceholder('3.2').first(); await box.fill(editName); await box.press('Enter'); await p.waitForTimeout(1500);
    } else {
      const title = editName.replace(/を編集$/, '');
      await p.locator('.slide-card').filter({ hasText: title }).first().locator('.thumbnail').first().click(); await p.waitForTimeout(1500);
    }
  }
  await p.getByRole('button', { name: '発表する' }).first().click(); await p.waitForTimeout(1500);
  const d = p.getByRole('dialog').filter({ hasText: '表示チェック' });
  if (await d.count()) { await d.getByRole('button', { name: 'このまま進む' }).click(); await p.waitForTimeout(800); }
  await p.mouse.move(5, 400); await p.waitForTimeout(600);
}
async function room(p, id) { await p.goto('/?room=' + id); await p.locator('.thumbnail').first().waitFor(); await p.waitForTimeout(2200); await p.addStyleTag({ content: '.toast{display:none!important}' }); }
module.exports.present = present; module.exports.room = room;
