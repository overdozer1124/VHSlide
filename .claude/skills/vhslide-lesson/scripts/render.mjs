// Local-only rendering of generated SVG figures, backgrounds and mascots.
// Renderers, first available wins: Chromium (pre-installed Playwright, as in Claude Code cloud sessions)
// → Inkscape → rsvg-convert → Python cairosvg (system python or the skill-local .venv-svg).
import {execFileSync, execSync} from "node:child_process";
import {createRequire} from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
let lastRenderer = null;
export const getLastRenderer = () => lastRenderer;
let browser, browserTried = false;
async function getBrowser() {
  if (browser || browserTried) return browser;
  browserTried = true;
  if (process.env.VHSLIDE_NO_CHROMIUM) return undefined;
  const require = createRequire(import.meta.url);
  let pw;
  try { pw = require("playwright"); } catch {
    try { pw = require(execSync("npm root -g", {stdio:["ignore","pipe","ignore"]}).toString().trim() + "/playwright"); } catch { return undefined; }
  }
  try { browser = await pw.chromium.launch(); } catch { browser = undefined; }
  return browser;
}
export async function closeRenderer() { if (browser) await browser.close(); browser = undefined; browserTried = false; }
// python with Pillow/cairosvg: VHSLIDE_SVG_PYTHON, then the skill-local venv, then python3
function py(mod) {
  const here = path.dirname(new URL(import.meta.url).pathname);
  for (const c of [process.env.VHSLIDE_SVG_PYTHON, path.join(here, "..", ".venv-svg", "bin", "python"), "python3"]) {
    if (!c) continue;
    try { execFileSync(c, ["-c", "import " + mod], {stdio:"ignore"}); return c; } catch {}
  }
  return "python3";
}
async function chromiumShot(svg, w, h, scale, type, quality, transparent) {
  const b = await getBrowser();
  if (!b) return undefined;
  const page = await b.newPage({ viewport: { width: Math.ceil(w), height: Math.ceil(h) }, deviceScaleFactor: scale });
  try {
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    const shot = type === "webp" ? "png" : type;
    const png = await page.screenshot({ type: shot, ...(shot === "jpeg" ? { quality } : { omitBackground: transparent }), clip: { x: 0, y: 0, width: w, height: h } });
    if (type !== "webp") return png;
    const url = await page.evaluate(async ([b64, q, alpha]) => {
      const im = new Image(); im.src = `data:image/png;base64,${b64}`; await im.decode();
      const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext("2d"); if (!alpha) { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(im, 0, 0); return c.toDataURL("image/webp", q / 100);
    }, [png.toString("base64"), quality, transparent]);
    return Buffer.from(url.split(",")[1], "base64");
  } finally { await page.close(); }
}
function checkSvg(svg) {
  // Only self-contained SVG graphics. Prohibit active content, external references and XML entity declarations.
  if (svg.length > 2_000_000 || /<!DOCTYPE|<!ENTITY|<\?|<(?:[\w-]+:)?(?:script|foreignObject|iframe|object|embed|image|style|feImage)\b|\bon[a-z]+\s*=|@import|\bxml:base\b/i.test(svg)) {
    throw Error("画像は外部参照・実行可能な要素のない自己完結型SVGにしてください。");
  }
  for (const m of svg.matchAll(/\b(?:[\w-]+:)?href\s*=\s*(["'])(.*?)\1/gi)) {
    if (!/^#[\w.-]+$/.test(m[2])) throw Error("SVGの外部リンクは利用できません。");
  }
  for (const m of svg.matchAll(/url\(\s*([^)]*)\)/gi)) {
    if (!/^['"]?#[\w.-]+['"]?$/.test(m[1].trim())) throw Error("SVGの外部リソースは利用できません。");
  }
  // XML numeric/entity references are unnecessary in generated SVG resource attributes.
  if (/&#(?:x[0-9a-f]+|[0-9]+);/i.test(svg)) throw Error("SVGの数値文字参照は使用しないでください。");
}
function convertPng(src,out,type,quality,transparent) {
  execFileSync(py("PIL"), ["-c", "import sys; from PIL import Image; im=Image.open(sys.argv[1]); t=sys.argv[3]; q=int(sys.argv[4]); im=im.convert('RGBA') if t=='webp' and sys.argv[5]=='1' else im.convert('RGB'); im.save(sys.argv[2], 'WEBP' if t=='webp' else 'JPEG', quality=q)",src,out,type,String(quality),transparent?"1":"0"],{stdio:"ignore",timeout:60000});
}
export async function svgToPng(svg,{scale=2,transparent=false,type="png",quality=82}={}) {
  checkSvg(svg);
  const head=svg.slice(0,svg.indexOf(">")+1);
  const w=Number(/\bwidth=["'](\d+(?:\.\d+)?)/.exec(head)?.[1]);
  const h=Number(/\bheight=["'](\d+(?:\.\d+)?)/.exec(head)?.[1]);
  if (!w || !h || !Number.isFinite(scale) || scale<=0 || w*scale>4096 || h*scale>4096) throw Error("SVGの幅・高さ・拡大率を確認してください。");
  if (type!=="png" && type!=="webp" && type!=="jpeg") throw Error("未対応の画像形式");
  const viaChromium = await chromiumShot(svg, w, h, scale, type, quality, transparent);
  if (viaChromium) { lastRenderer="Chromium"; return viaChromium; }
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"vhslide-svg-"));
  const src=path.join(tmp,"image.svg"), png=path.join(tmp,"image.png"), out=path.join(tmp,"image.bin");
  fs.writeFileSync(src,svg);
  try {
    try {
      execFileSync("inkscape",[src,"--export-area-page","--export-type=png","--export-filename="+png,"--export-dpi="+96*scale],{stdio:"ignore",timeout:60000});
      lastRenderer="Inkscape";
    } catch {
      try {
        execFileSync("rsvg-convert",["-z",String(scale),"-o",png,src],{stdio:"ignore",timeout:60000});
        lastRenderer="rsvg-convert";
      } catch {
        svg=svg.replace(/<(rect|circle|path|g|image|text)[^>]*filter="url\(#(grain|parch|cracks)\)"[^>]*\/>/g,"");
        fs.writeFileSync(src,svg);
        execFileSync(py("cairosvg"),["-c","import cairosvg,sys; cairosvg.svg2png(url=sys.argv[1],write_to=sys.argv[2],scale=float(sys.argv[3]))",src,png,String(scale)],{stdio:"ignore",timeout:60000});
        lastRenderer="CairoSVG";
      }
    }
    if (type==="png") return fs.readFileSync(png);
    if (type!=="webp" && type!=="jpeg") throw Error("未対応の画像形式");
    convertPng(png,out,type,quality,transparent);
    return fs.readFileSync(out);
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}

/** Natural size of PNG / JPEG / GIF / WebP bytes, or undefined. */
export function imageSize(buf) {
  if (buf.length < 30) return undefined;
  if (buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.toString("ascii", 0, 3) === "GIF") return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
}

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
// Slide pictures are illustrations: a slide is 960 px wide, so larger pictures only fill the deck
// (VHSlide auto-saves the open deck to about 5MB of browser storage). Figures drawn as SVG keep a little
// more width so their small labels stay sharp on a projector.
export const IMAGE_LIMITS = { photoMaxWidth: 960, photoQuality: 75, photoMaxBytes: 120 * 1024, svgMaxWidth: 1200, svgQuality: 82 };

/** Re-encode a raster picture as WebP no wider than maxW (keeps transparency). Returns the original if it cannot. */
async function shrinkRaster(buf, mime, maxW, quality) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "img-"));
  const src = path.join(tmp, "in"), out = path.join(tmp, "out.webp");
  fs.writeFileSync(src, buf);
  try {
    execFileSync(py("PIL"), ["-c", "import sys; from PIL import Image; im=Image.open(sys.argv[1]); mw=int(sys.argv[3]); k=min(1, mw/im.width); im=im.convert('RGBA') if im.mode in ('RGBA','LA','P') else im.convert('RGB'); im=im.resize((max(1,round(im.width*k)), max(1,round(im.height*k))), Image.LANCZOS); im.save(sys.argv[2], 'WEBP', quality=int(sys.argv[4]))", src, out, String(maxW), String(quality)], {stdio:"ignore",timeout:60000});
    return fs.readFileSync(out);
  } catch { return buf; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Load a figure file (png/jpg/webp/gif, or svg which is rendered) as a data URL with its size.
 *  Pictures are made light automatically: SVG → WebP at most svgMaxWidth px wide; a raster picture wider than
 *  photoMaxWidth or heavier than photoMaxBytes → WebP at most photoMaxWidth px wide. GIFs are left as they are. */
export async function loadImage(path) {
  const ext = path.split(".").pop().toLowerCase();
  const L = IMAGE_LIMITS;
  if (ext === "svg") {
    const svg = fs.readFileSync(path, "utf8");
    const w = Number(/\bwidth=["'](\d+(?:\.\d+)?)/.exec(svg.slice(0, svg.indexOf(">") + 1))?.[1]) || 960;
    const scale = Math.min(2, L.svgMaxWidth / w);
    const pic = await svgToPng(svg, { scale, type: "webp", quality: L.svgQuality });
    // Report the size at scale 2, as before: layout uses it only for the aspect ratio, and rounding a smaller
    // picture's pixel size would move the figure by a fraction of a pixel (and break parity with build_deck.py).
    const h = Number(/\bheight=["'](\d+(?:\.\d+)?)/.exec(svg.slice(0, svg.indexOf(">") + 1))?.[1]) || 540;
    return { src: `data:image/webp;base64,${pic.toString("base64")}`, w: Math.round(w * 2), h: Math.round(h * 2) };
  }
  if (!MIME[ext]) throw Error(`使えない画像形式です: ${path}`);
  let buf = fs.readFileSync(path), mime = MIME[ext];
  const size0 = imageSize(buf) ?? { w: 16, h: 9 };
  if (ext !== "gif" && (size0.w > L.photoMaxWidth || buf.length > L.photoMaxBytes)) {
    const small = await shrinkRaster(buf, mime, L.photoMaxWidth, L.photoQuality);
    if (small.length < buf.length) { buf = small; mime = "image/webp"; }
  }
  // The original size gives the aspect ratio (a resized picture's rounded pixel size would shift the layout slightly).
  return { src: `data:${mime};base64,${buf.toString("base64")}`, w: size0.w, h: size0.h };
}
