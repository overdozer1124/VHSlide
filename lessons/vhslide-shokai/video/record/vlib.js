// Recording helpers: a context that records video at 1440x810 with a visible cursor.
const { chromium, B, H } = require('./lib');
const VP = { width: 1440, height: 810 };
const CURSOR = `
(() => { if (window.__cur || window !== window.top) return; window.__cur = 1;
 Element.prototype.requestFullscreen = function () { return Promise.resolve(); };
 const add = () => { const c = document.createElement('div'); c.id='__cur';
  c.style.cssText='position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(255,190,40,.55);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;transition:transform .12s';
  document.documentElement.appendChild(c);
  addEventListener('mousemove', e => { c.style.left=e.clientX+'px'; c.style.top=e.clientY+'px'; }, true);
  addEventListener('mousedown', () => c.style.transform='scale(.7)', true);
  addEventListener('mouseup', () => c.style.transform='scale(1)', true); };
 if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add); })();`;
async function rec(browser, name, dir) {
  const c = await browser.newContext({ baseURL: B, viewport: VP, deviceScaleFactor: 1, locale: 'ja-JP',
    recordVideo: dir ? { dir, size: VP } : undefined });
  await c.addInitScript(CURSOR);
  const p = await c.newPage();
  await p.route('https://accounts.google.com/**', r => r.abort());
  const r = await p.request.post('/api/auth/google', { headers: H, data: { credential: name } });
  if (r.status() !== 200) throw new Error('login ' + name);
  return p;
}
// move the cursor smoothly to an element (or point) and optionally click
async function glide(p, target, { click = true, steps = 25, pause = 350 } = {}) {
  let x, y;
  if (Array.isArray(target)) [x, y] = target;
  else { const b = await target.boundingBox(); x = b.x + b.width / 2; y = b.y + b.height / 2; }
  await p.mouse.move(x, y, { steps }); await p.waitForTimeout(pause);
  if (click) { await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up(); await p.waitForTimeout(pause); }
}
// finish: close context and move the video file to out
async function done(p, out) {
  const v = p.video(); await p.context().close();
  if (v) { const f = await v.path(); require('fs').renameSync(f, out); }
}
module.exports = { chromium, rec, glide, done, VP, H };
const _rec = module.exports.rec;
module.exports.rec = async (...a) => { const p = await _rec(...a); p.__t0 = Date.now(); return p; };
module.exports.mark = (p) => (Date.now() - p.__t0) / 1000;
module.exports.calm = async (p) => p.addStyleTag({ content: '.toast,[role=status]{display:none!important}' }).catch(() => {});
