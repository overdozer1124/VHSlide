// Compose framed screenshots for the VHSlide intro deck.
// usage: node frames.js <materials dir> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [mat, out] = process.argv.slice(2);
const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(mat, f)).toString('base64');
const IM = { map: b64('map.png'), editor: b64('editor.png'), present: b64('present.png') };

const css = `
*{box-sizing:border-box;margin:0}
body{background:#fff;font-family:'IPAPGothic',sans-serif}
.stage{position:relative;background:#fff;overflow:hidden}
.win{position:absolute;border-radius:14px;overflow:hidden;background:#fff;
  box-shadow:0 18px 40px rgba(36,50,74,.22),0 3px 10px rgba(36,50,74,.12);border:1px solid #dbe3ef}
.bar{height:30px;background:#eef3fa;display:flex;align-items:center;padding:0 12px;gap:7px;border-bottom:1px solid #dbe3ef}
.dot{width:11px;height:11px;border-radius:50%}
.url{margin-left:14px;flex:1;height:18px;border-radius:9px;background:#fff;border:1px solid #dbe3ef;font-size:11px;color:#8a97ab;line-height:16px;padding-left:10px}
.shot{display:block;background-repeat:no-repeat}
.screen{position:absolute;border-radius:18px;background:#24324a;padding:14px;box-shadow:0 18px 40px rgba(36,50,74,.25)}
.screen .shot{border-radius:6px}
.lens{position:absolute;border-radius:16px;overflow:hidden;border:4px solid #2b7de9;box-shadow:0 14px 30px rgba(43,125,233,.28)}
`;
function win(x, y, w, img, crop, title) { // crop: [sx, sy, sw, sh] in source px
  const [sx, sy, sw, sh] = crop || [0, 0, 1440, 900];
  const k = w / sw, h = sh * k;
  return `<div class="win" style="left:${x}px;top:${y}px;width:${w}px">
    <div class="bar"><span class="dot" style="background:#ff6b6b"></span><span class="dot" style="background:#ffc542"></span><span class="dot" style="background:#3ecf8e"></span><span class="url">${title || 'VHSlide'}</span></div>
    <div class="shot" style="width:${w}px;height:${h}px;background-image:url(${IM[img]});background-size:${1440 * k}px ${900 * k}px;background-position:${-sx * k}px ${-sy * k}px"></div></div>`;
}
function lens(x, y, w, img, crop, color) {
  const [sx, sy, sw, sh] = crop; const k = w / sw, h = sh * k;
  return `<div class="lens" style="left:${x}px;top:${y}px;width:${w + 8}px;border-color:${color || '#2b7de9'}">
    <div class="shot" style="width:${w}px;height:${h}px;background-image:url(${IM[img]});background-size:${1440 * k}px ${900 * k}px;background-position:${-sx * k}px ${-sy * k}px"></div></div>`;
}
function screen(x, y, w, img) {
  const h = w * 900 / 1440;
  return `<div class="screen" style="left:${x}px;top:${y}px"><div class="shot" style="width:${w}px;height:${h}px;background-image:url(${IM[img]});background-size:${w}px ${h}px"></div></div>
  <div style="position:absolute;left:${x + w / 2 - 50}px;top:${y + h + 28}px;width:128px;height:14px;border-radius:0 0 10px 10px;background:#3b4a63"></div>`;
}
// each: name, width, height, html
const jobs = [
  // cover collage: map back, editor middle, present front
  ['cover', 1000, 760, `${win(40, 40, 620, 'map', [0, 0, 1440, 900], '全体マップ')}${win(300, 220, 620, 'editor', null, 'ページを編集')}${screen(140, 430, 480, 'present')}`],
  ['map-full', 1300, 760, win(30, 26, 1240, 'map', [0, 0, 1440, 600], '全体マップ')],
  ['map-grid', 1240, 640, lens(24, 24, 1180, 'map', [12, 108, 900, 460])],
  ['editor-full', 1300, 870, win(30, 26, 1240, 'editor', null, 'ページを編集')],
  ['editor-tools', 1300, 160, lens(24, 24, 1240, 'editor', [236, 50, 830, 40], '#ff5c8a')],
  ['present-full', 1240, 860, screen(40, 30, 1120, 'present')],
];
(async () => {
  const br = await chromium.launch();
  const p = await br.newPage({ deviceScaleFactor: 1 });
  for (const [name, w, h, html] of jobs) {
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<style>${css}</style><div class="stage" style="width:${w}px;height:${h}px">${html}</div>`);
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(out, name + '.png') });
    console.log(name);
  }
  await br.close();
})();
