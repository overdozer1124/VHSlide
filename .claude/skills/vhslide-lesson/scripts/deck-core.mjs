// Core of the lesson deck builder, shared by the Node CLI (build-deck.mjs) and the browser converter (gemini/converter).
// buildDeck(spec, options) → VHSlide deck object. All I/O goes through options.io:
//   io.svgToDataUrl(svg, {scale, transparent, type, quality}) → "data:image/…;base64,…"
//   io.loadImage(ref) → {src, w, h}   (ref: a file path / uploaded file name, or a data: URL)
//   io.mascotFallback?(themeName, kind, pose) → data URL   (optional, when SVG cannot be drawn)
// A spec image may also be inline SVG markup ("<svg …>…</svg>"): it is drawn through io.svgToDataUrl.
import { resolveTheme } from "./themes.mjs";
import { chooseScene, scenes } from "./scenes.mjs";
import { chooseMascot } from "./subjects.mjs";
import { mascotSvg } from "./mascot.mjs";
import { decorSvg, printBackdrop, mix } from "./decor.mjs";
import { iconSvg } from "./icons.mjs";

const W = 960, H = 540, X0 = 36, X1 = 924, BOTTOM = 516;

export async function buildDeck(spec, o = {}) {
const io = o.io;
const warn = o.warn ?? ((...a) => console.warn(...a));
const layout = o.layout ?? spec.layout ?? "lesson-rows";
if (!["lesson-rows", "phase-grid"].includes(layout)) throw Error(`layout は lesson-rows か phase-grid です: ${layout}`);
const T = resolveTheme(o.theme ?? spec.theme ?? "natural");
const modern = spec.visualStyle !== "classic";
if (modern) {
  T.shadow = false;
  if (!T.custom && ["waves","cloth","blobs"].includes(T.decor?.style)) {
    T.paper = true;
    T.decor = {...T.decor, titleDark:false, titleInk:T.ink, sectionInk:T.ink, sectionNum:T.primary};
    if (T.name === "shokutaku") Object.assign(T, {
      bg:"#fffcf6", ink:"#203d35", primary:"#aa4027", accent:"#276248",
      primarySoft:"#fbe9dd", accentSoft:"#e5f2e7", line:"#cadbd0", sub:"#52645b"
    });
  }
}
let mascotArg, mascotSpec, useMascot;
function selectCharacter(L) {
  mascotSpec = o.mascot ?? L.mascot ?? spec.mascot;
  const requested = typeof mascotSpec === "string" ? mascotSpec : mascotSpec?.kind;
  mascotArg = requested && requested !== "auto" ? requested : modern ? chooseMascot(spec,L) : "onigiri";
  useMascot = mascotArg !== "none";
  for (const key of Object.keys(images)) delete images[key];
}
if (!spec || typeof spec !== "object") throw Error("レッスン仕様がJSONのオブジェクトではありません。");
if (!spec.title) throw Error("title（作品名）がありません。");
/** Images: inline SVG markup is drawn here; everything else is resolved by the host. */
async function loadImg(ref) {
  const r = String(ref ?? "").trim();
  if (r.startsWith("<svg")) {
    const head = r.slice(0, r.indexOf(">") + 1);
    const w = Number(/\bwidth=["'](\d+(?:\.\d+)?)/.exec(head)?.[1]), h = Number(/\bheight=["'](\d+(?:\.\d+)?)/.exec(head)?.[1]);
    if (!w || !h) throw Error("SVGの図には width と height を数値で書いてください（例：width=\"800\" height=\"450\"）。");
    const svg = /xmlns=/.test(head) ? r : r.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    return { src: await io.svgToDataUrl(svg, { scale: Math.min(2, 1600 / w) }), w, h }; // at most 1600px wide: sharp on screen, light to save
  }
  return io.loadImage(r);
}

// ---------- primitives ----------
let seq = 0;
const nid = p => `${p}-${(++seq).toString(36)}`;
const lineH = 1.5;
/** Rough line count for mostly-Japanese text (full-width ≈ 1em, ASCII ≈ 0.55em). */
function lines(text, w, fs) {
  return String(text).split("\n").reduce((n, para) => {
    let width = 0;
    for (const ch of para) width += /[\x20-\x7e]/.test(ch) ? 0.56 : 1;
    return n + Math.max(1, Math.ceil((width * fs) / Math.max(10, w - 4)));
  }, 0);
}
/** Largest font size ≤ fs (≥ min) whose wrapped text fits the box. */
function fit(text, w, h, fs, min = 14) {
  let s = fs;
  while (s > min && lines(text, w, s) * s * lineH > h) s -= 1;
  return s;
}
/** Fonts (VHSlide 0.101+): applied through richText. o.font overrides; headings use T.headingFont, body T.font. */
const FONTS = ["sans", "serif", "mono", "rounded", "klee", "yomogi", "ud", "brush", "shippori"];
const useFonts = !o.noFonts;
function richOps(t, size, o, color) {
  const attrs = { font: o.font, size: `${size}px`, color, ...(o.bold ? { bold: true } : {}) };
  const ops = [];
  String(t).split("\n").forEach(line => {
    if (line) ops.push({ insert: line, attributes: attrs });
    ops.push(o.align && o.align !== "left" ? { insert: "\n", attributes: { align: o.align } } : { insert: "\n" });
  });
  return ops;
}
const text = (t, x, y, w, h, fs = 20, o = {}) => {
  const fontSize = Math.min(120, Math.max(12, o.noFit ? fs : fit(t, w, h, fs, o.min))), color = o.color ?? T.ink;
  const font = useFonts ? o.font ?? (o.heading ? T.headingFont : T.font) : undefined;
  if (font && !FONTS.includes(font)) throw Error(`使えない書体です: ${font}（${FONTS.join(", ")}）`);
  return {
    id: nid("t"), type: "text", x: r(x), y: r(y), w: r(w), h: r(h), text: t, fontSize, color,
    ...(o.bold ? { bold: true } : {}), ...(o.align ? { textAlign: o.align } : {}), ...(o.valign ? { verticalAlign: o.valign } : {}),
    ...(font && font !== "sans" ? { richText: richOps(t, fontSize, { ...o, font }, color) } : {}),
    ...(o.vertical ? { writingMode: "vertical-rl" } : {}),
  };
};
const rect = (x, y, w, h, fill, o = {}) => ({
  id: nid("r"), type: "shape", shape: o.shape ?? "rect", x: r(x), y: r(y), w: r(Math.max(20, w)), h: r(Math.max(20, h)),
  fill, stroke: o.stroke ?? fill, strokeWidth: o.strokeWidth ?? 0,
});
const r = v => Math.round(v * 10) / 10;
/** Thin bars must be ≥20px in VHSlide, so draw them as part of a wider shape stack instead. */
const bar = (x, y, w, h, fill) => (w >= 20 && h >= 20 ? rect(x, y, w, h, fill) : null);

/** Card background in the theme's style. Returns elements and the inner text box. */
let tileNo = 0; // cycles the tile colours of bento / sticky cards
const hline = (x, y, w, color, width = 1) => ({ id: nid("l"), type: "line", x: r(x), y: r(y - 10), w: r(Math.max(20, w)), h: 20, stroke: color, strokeWidth: width, lineStart: { x: 0, y: 50 }, lineEnd: { x: 100, y: 50 } });
const vline = (x, y, h, color, width = 1) => ({ id: nid("l"), type: "line", x: r(x - 10), y: r(y), w: 20, h: r(Math.max(20, h)), stroke: color, strokeWidth: width, lineStart: { x: 50, y: 0 }, lineEnd: { x: 50, y: 100 } });
/** Card background in the theme's style. Returns elements and the inner text box. */
function card(x, y, w, h, tone = "plain") {
  const soft = tone === "accent" ? T.accentSoft : tone === "primary" ? T.primarySoft : T.surface;
  const edge = tone === "accent" ? T.accent : tone === "primary" ? T.primary : T.line;
  const tile = T.tiles ? T.tiles[tileNo++ % T.tiles.length] : soft;
  const els = [];
  let pad = 16;
  if (T.shadow !== false && ["fill", "bento", "sticky", "strip", "outline"].includes(T.card ?? "strip"))
    els.push({ ...rect(x + 2, y + 6, w, h, T.shadowColor ?? "#1d2533", { shape: T.card === "bento" ? "rounded" : "rect" }), opacity: T.shadowOpacity ?? 0.1 });
  if (T.card === "fill") els.push(rect(x, y, w, h, tone === "plain" ? T.surface : soft));
  else if (T.card === "outline") els.push(rect(x, y, w, h, edge), rect(x + 2, y + 2, w - 4, h - 4, tone === "plain" ? T.surface : soft)); // even border on every side
  else if (T.card === "brutal") { // thick black frame with an offset hard shadow
    els.push(rect(x + 6, y + 6, w - 6, h - 6, T.ink), rect(x, y, w - 6, h - 6, T.ink), rect(x + 3, y + 3, w - 12, h - 12, tone === "plain" ? T.surface : tone === "accent" ? T.accentSoft : tile));
    pad = 18;
  } else if (T.card === "bento") els.push(rect(x, y, w, h, tone === "plain" ? T.surface : tone === "accent" ? T.accentSoft : tile, { shape: "rounded" }));
  else if (T.card === "sticky") { // sticky note with a strip of tape
    els.push(rect(x, y, w, h, tone === "plain" ? T.surface : tone === "accent" ? T.accentSoft : tile), rect(x + w / 2 - 36, y - 10, 72, 22, T.tape ?? "#f4ecd6"));
    pad = 18;
  } else { // strip: accent bar is the left 8px of a wider shape hidden under the panel
    els.push(rect(x, y, Math.min(w, 28), h, tone === "plain" ? T.line : edge));
    els.push(rect(x + 8, y, w - 8, h, tone === "plain" ? T.surface : soft));
    pad = 22;
  }
  return { els, inner: { x: x + pad, y: y + 10, w: w - pad - 14 - (T.card === "brutal" ? 6 : 0), h: h - 20 - (T.card === "brutal" ? 6 : 0) } };
}
function cardText(x, y, w, h, body, { tone = "plain", fs = 20, title, align, valign = "middle", bold, heading } = {}) {
  const c = card(x, y, w, h, tone);
  const i = c.inner;
  if (!title) return [...c.els, text(body, i.x, i.y, i.w, i.h, fs, { align, valign, bold, heading })];
  const th = Math.min(40, i.h * 0.35);
  return [...c.els,
    text(title, i.x, i.y, i.w, th, Math.min(26, fs + 4), { bold: true, color: tone === "plain" ? T.accent : T.ink, heading: true }),
    text(body, i.x, i.y + th + 4, i.w, i.h - th - 4, fs, { align, valign: "top" })];
}

// ---------- images ----------
const images = {};
async function mascot(pose) {
  if (!useMascot) return undefined;
  if (!images[pose]) {
    const ref = mascotSpec?.poses?.[pose] ?? mascotSpec?.image;
    if (ref) return images[pose] = (await loadImg(ref)).src;
    const painted = (modern || !["onigiri","book","ninjin","hiyoko","kokeshi","sprout","drop","blob","heian","bunjin"].includes(mascotArg)) && io.paintedMascot?.(mascotArg, pose);
    if (painted) return images[pose] = painted;
    try { images[pose] = await io.svgToDataUrl(mascotSvg(mascotArg, pose, T.mascot), { scale: 1.2, transparent: true, type: "webp", quality: 82 }); }
    catch (e) { // no SVG renderer: use a pre-rendered character of the base theme, if the host has one
      const fb = io.mascotFallback ? await io.mascotFallback(T.name, mascotArg, pose) : undefined;
      if (!fb) throw e;
      if (T.custom) warn(`※ SVGを描画できないため、キャラクターは「${T.name}」の色で入れます。`);
      images[pose] = fb;
    }
  }
  return images[pose];
}
// ---------- decor (textured backdrops) and icons ----------
const decorOn = !!T.decor && !o.flat && (spec.decor ?? true);
const backdrops = {};
const baseTheme = structuredClone(T);
let scene;
function selectScene(L) {
  Object.assign(T, structuredClone(baseTheme));
  for (const key of Object.keys(backdrops)) delete backdrops[key];
  decorFailed = false;
  const pref = L.backgroundSet ?? spec.backgroundSet ?? "auto";
  const preserve = pref === "auto" && (T.custom || ["chalk","emaki","kanseki","wa","greek","board","notebook"].includes(T.name));
  scene = modern && decorOn && io.sceneImage && !preserve ? chooseScene(spec,L,mascotArg) : null;
  if (!scene) return;
  const [ink] = scenes[scene];
  Object.assign(T, {bg:"#ffffff", surface:"#ffffff", ink:"#233339", sub:"#485759",
    primary:ink, onPrimary:"#ffffff", primarySoft:mix(ink,"#ffffff",0.91),
    accent:ink, onAccent:"#ffffff", accentSoft:mix(ink,"#ffffff",0.90),
    line:mix(ink,"#ffffff",0.72), header:"underline", card:"fill"});
}
let decorFailed = false;
async function backdrop(kind) {
  if (!decorOn || decorFailed) return undefined;
  if (!(kind in backdrops)) {
    if (scene) {
      if (kind === "plain") return undefined;
      return backdrops[kind] = io.sceneImage(scene,kind);
    }
    try {
      const svgText = (modern ? printBackdrop : decorSvg)(T, kind);
      // WebP: the same backdrop is stored on every page, and VHSlide auto-saves the whole deck to ~5MB of browser storage.
      backdrops[kind] = await io.svgToDataUrl(svgText, { scale: 0.8, type: "webp", quality: 62 });
    } catch (e) { decorFailed = true; warn("※ 装飾の背景を描画できないため、背景なしで作ります:", e.message); return undefined; }
  }
  return backdrops[kind];
}
/** True once the decorated backdrop is in use (so headers can drop their own flat bands). */
const decorReady = () => decorOn && !decorFailed;
const icons = {};
async function iconEl(name, x, y, s, bg = T.accent) {
  const ink = bg === T.accent ? T.onAccent : bg === T.primary ? T.onPrimary : "#ffffff";
  const key = `${name}:${ink}`;
  if (!(key in icons)) {
    try { icons[key] = await io.svgToDataUrl(iconSvg(name, ink), { scale: 1, transparent: true }); }
    catch { icons[key] = null; }
  }
  const els = [rect(x, y, s, s, bg, { shape: "circle" })];
  if (icons[key]) els.push({ id: nid("ic"), type: "image", x: r(x + s * 0.18), y: r(y + s * 0.18), w: r(s * 0.64), h: r(s * 0.64), src: icons[key], altText: "", aspectLocked: true });
  return els;
}
const mascotEl = async (pose, x, y, s) => {
  const src = await mascot(pose);
  return src ? [{ id: nid("m"), type: "image", x, y, w: s, h: s, src, altText: "マスコット", aspectLocked: true }] : [];
};
async function figure(file, x, y, w, h, alt) {
  const img = await loadImg(file);
  const k = Math.min(w / img.w, h / img.h);
  const iw = img.w * k, ih = img.h * k;
  return { el: { id: nid("i"), type: "image", x: r(x + (w - iw) / 2), y: r(y), w: r(iw), h: r(ih), src: img.src, altText: alt ?? "", aspectLocked: true }, h: ih };
}

// ---------- worksheet ----------
let ws; // current lesson worksheet
function field(f, x, y, w, h, fs = 18, opts = {}) {
  const kind = f.type ?? f.kind ?? "text";
  const id = f.id ?? `q${ws.fields.length + 1}`;
  if (ws.fields.some(g => g.id === id)) throw Error(`入力欄のIDが重複しています: ${id}`);
  const sectionTitle = ws.section;
  const sectionId = `s${ws.sectionIds.indexOf(sectionTitle) + 1 || ws.sectionIds.push(sectionTitle)}`;
  // VHSlide accepts a reason box and public results only on choice fields, and options only on choice and order (並べ替え) fields:
  // drop them elsewhere instead of failing.
  const choice = kind === "single" || kind === "multiple", listed = choice || kind === "order";
  const dropped = [!listed && f.options?.length && "選択肢", !choice && f.reason && "理由欄", !choice && f.public && "集計の公開"].filter(Boolean);
  if (dropped.length) warn(`※ 入力欄「${f.label}」は${kind === "order" ? "並べ替え" : "選択式ではない"}ため、${dropped.join("・")}を外しました。`);
  const labelOk = kind !== "checkbox";
  const wf = {
    id, label: f.label, kind, options: listed ? [...new Set((f.options ?? []).map(String))] : [], placeholder: f.placeholder ?? "",
    section: sectionTitle, sectionId, wide: true,
    ...(f.reason && choice ? { reason: true } : {}), ...(f.public && choice ? { aggregatePublic: true } : {}),
    ...(f.height ? { inputHeight: f.height } : {}),
    ...(f.hideLabel && labelOk ? { hideLabel: true } : {}),
    // 0.131: label beside the box (for low boxes), optionally vertical; or a tighter label above.
    ...(f.labelLeft && labelOk ? { labelLayout: "left" } : {}),
    ...(f.labelVertical && f.labelLeft && labelOk ? { labelVertical: true } : {}),
    ...(f.labelCompact && labelOk ? { labelCompact: true } : {}),
    // 0.133–0.134: 並べ替え. options are the correct order; asListed shows them unshuffled.
    ...(kind === "order" && f.asListed ? { orderAsListed: true } : {}),
    // 0.149: choices one per line (long choices do not run into each other).
    ...(choice && f.optionsVertical ? { optionsVertical: true } : {}),
    ...(kind === "radar" && f.radar ? { radar: f.radar } : {}),
  };
  if (kind === "order" && (wf.options.length < 2 || wf.options.length > 10)) throw Error(`並べ替えの入力欄「${f.label}」の項目（options）は、正しい順番で2〜10個にしてください。`);
  ws.fields.push(wf);
  // Since VHSlide 0.106.4 the drawing canvas follows the frame's shape; just avoid frames too small to draw in.
  if ((kind === "drawing" || kind === "free") && (h < 120 || w < 160))
    warn(`※ 画像・手描きの入力欄「${f.label}」が小さく、描いたり貼ったりしにくくなります（幅160・高さ120以上を推奨）。`);
  return {
    id: nid("f"), type: "shape", shape: "rounded", x: r(x), y: r(y), w: r(w), h: r(h),
    fill: "#ffffff",
    stroke: opts.stroke ?? T.accent, strokeWidth: opts.strokeWidth ?? 2, color: "#1d1f23", fontSize: fs, text: f.label,
    responseField: { source: "worksheet", deckId: ws.deckId, worksheetId: ws.worksheetId, field: wf, showLabel: true, showSection: false },
  };
}

// ---------- header ----------
function header(tag, title, meta) {
  const els = [];
  let top;
  if (scene) {
    const extra = meta && meta !== tag;
    els.push(text(tag,36,extra?6:14,136,extra?30:44,18,{bold:true,color:T.primary,valign:"middle",min:12}),
      text(title,180,6,514,62,29,{bold:true,heading:true,color:T.ink,valign:"middle",min:16}));
    if (extra) els.push(text(meta,36,37,136,28,14,{color:T.sub,valign:"middle",min:11}));
    return {els,top:94};
  }
  if (T.paper && decorReady()) {
    els.push(text(tag,36,14,142,44,18,{bold:true,color:T.ink,valign:"middle"}),
      text(title,184,6,meta ? 582 : 556,60,30,{bold:true,heading:true,color:T.ink,valign:"middle",min:17}));
    if (meta && meta !== tag) els.push(text(meta,772,16,152,40,16,{color:T.sub,align:"right",valign:"middle",min:12}));
    return {els, top:94};
  }
  if (decorReady() && T.decor.headerBand) { // the backdrop draws the band; only the chip and the title go on top
    els.push({ ...rect(22, 14, 152, 42, "#ffffff", { shape: "rounded" }) });
    els.push(text(tag, 22, 16, 152, 38, 16, { color: T.primary, bold: true, align: "center", valign: "middle", min: 12 }));
    els.push(text(title, 192, 8, 640, 54, 29, { color: T.decor.headInk ?? "#ffffff", bold: true, valign: "middle", min: 18, heading: true }));
    if (meta) els.push(text(meta, 800, 18, 140, 28, 13, { color: T.decor.headInk ?? "#ffffff", align: "right", valign: "middle", min: 12 }));
    return { els, top: T.decor.top ?? 100 };
  }
  if (T.header === "band" || T.header === "chalk") {
    const fill = T.header === "band" ? T.primary : T.bg;
    if (!(decorReady() && T.header === "chalk")) els.push(rect(0, 0, W, 64, fill));
    els.push({ ...rect(18, 12, 150, 40, T.accent, { shape: "rounded" }) });
    els.push(text(tag, 18, 14, 150, 36, 16, { color: T.onAccent, bold: true, align: "center", valign: "middle", min: 12 }));
    els.push(text(title, 186, 8, 650, 50, 28, { color: T.header === "band" ? T.onPrimary : T.accent, bold: true, valign: "middle", min: 18, heading: true }));
    if (T.header === "chalk" && !decorReady()) els.push(rect(18, 62, 924, 20, T.line), rect(18, 64, 924, 20, T.bg));
    else if (T.header === "chalk") els.push(hline(24, 70, 912, T.line, 2));
    top = 78;
  } else if (T.header === "gingham") { // tablecloth: coloured band with a checked edge
    els.push(rect(0, 0, W, 64, T.primary));
    els.push({ ...rect(18, 12, 150, 40, T.surface, { shape: "rounded" }) });
    els.push(text(tag, 18, 14, 150, 36, 16, { color: T.primary, bold: true, align: "center", valign: "middle", min: 12 }));
    els.push(text(title, 186, 8, 650, 50, 28, { color: T.onPrimary, bold: true, valign: "middle", min: 18, heading: true }));
    for (let i = 0; i < W / 40; i++) els.push(rect(i * 40, 64, 40, 20, i % 2 ? T.surface : T.primarySoft));
    top = 96;
  } else if (T.header === "tab") {
    els.push(rect(0, 0, W, 72, T.surface));
    els.push(rect(0, 18, 190, 40, T.accent, { shape: "rounded" }), rect(0, 18, 40, 40, T.accent));
    els.push(text(tag, 20, 20, 160, 36, 17, { color: T.onAccent, bold: true, align: "center", valign: "middle", min: 12 }));
    els.push(text(title, 206, 12, 640, 52, 28, { bold: true, valign: "middle", min: 18, heading: true }));
    els.push(rect(0, 70, W, 20, T.line), rect(0, 74, W, 20, T.bg));
    top = 92;
  } else if (T.header === "brutal") { // chip with a hard shadow + big bold title
    els.push(rect(24, 22, 150, 44, T.ink), rect(18, 16, 150, 44, T.ink), rect(21, 19, 144, 38, T.chip ?? T.accentSoft));
    els.push(text(tag, 21, 19, 144, 38, 16, { color: T.ink, bold: true, align: "center", valign: "middle", min: 12 }));
    els.push(text(title, 190, 10, 640, 56, 30, { bold: true, valign: "middle", min: 18, heading: true }));
    top = 86;
  } else if (T.header === "bento") { // pill tag + title on the light ground; content tiles follow
    els.push(rect(X0, 22, 130, 36, T.accent, { shape: "rounded" }));
    els.push(text(tag, X0, 22, 130, 36, 15, { color: T.onAccent, bold: true, align: "center", valign: "middle", min: 12 }));
    els.push(text(title, X0 + 146, 12, 660, 56, 30, { bold: true, valign: "middle", min: 18, heading: true }));
    top = 80;
  } else if (T.header === "notebook") { // ruled paper with a red margin; date-like tag and handwritten title
    for (let y = 120; y < H; y += 40) els.push(hline(0, y, W, T.line));
    els.push(vline(86, 0, H, T.margin ?? "#f0a3a3", 2));
    for (const y of [60, 270, 480]) els.push(rect(22, y - 10, 20, 20, T.hole ?? "#e7e2d6", { shape: "circle" }));
    els.push(text(tag, 104, 26, 180, 30, 17, { color: T.accent, bold: true, valign: "middle", min: 12, heading: true }));
    els.push(text(title, 290, 16, 560, 50, 30, { bold: true, valign: "middle", min: 18, heading: true }));
    top = 88;
  } else if (T.header === "board") { // cork board: title on a paper strip
    els.push(rect(X0, 16, 640, 56, T.surface), rect(X0, 66, 640, 20, T.accent), rect(X0, 72, 640, 20, T.bg));
    els.push(text(`${tag}｜${title}`, X0 + 16, 18, 610, 50, 26, { bold: true, valign: "middle", min: 16, heading: true }));
    top = 96;
  } else if (T.header === "magazine") { // letter-spaced kicker, big title, hairline rule
    els.push(text(tag, X0 + 4, 16, 400, 24, 14, { color: T.accent, bold: true, min: 12 }));
    els.push(text(title, X0, 36, 780, 52, 34, { bold: true, valign: "middle", min: 20, heading: true }));
    els.push(hline(X0, 96, X1 - X0, T.ink, 1));
    top = 108;
  } else { // underline / minimal
    els.push(text(tag, X0, 14, 300, 24, 14, { color: T.accent, bold: true, min: 12 }));
    els.push(text(title, X0, 34, 760, 44, 28, { bold: true, valign: "middle", min: 18, heading: true }));
    if (T.header === "underline") els.push(rect(X0, 80, 84, 20, T.accent), rect(X0, 84, 84, 20, T.bg));
    else els.push(rect(X0, 82, X1 - X0, 20, T.line), rect(X0, 83, X1 - X0, 20, T.bg));
    top = 98;
  }
  if (meta) els.push(text(meta, 800, 18, 140, 28, 13, { color: T.header === "band" || T.header === "gingham" ? T.onPrimary : T.sub, align: "right", valign: "middle", min: 12 }));
  return { els, top };
}

/** Question band: prompt on the left, thinking mascot on the right. */
async function ask(prompt, y, h = 72) {
  const mw = useMascot ? h + 18 : 0;
  if (T.icons === false || (modern && useMascot)) return [...cardText(X0, y, X1 - X0 - mw, h, prompt, { tone: "accent", fs: 21, bold: true, align: "center" }), ...(await mascotEl("think", X1 - h - 4, y - 4, h + 8))];
  const s = Math.min(58, h - 6), bx = X0 + s / 2;
  const c = card(bx, y, X1 - X0 - mw - s / 2, h, "accent");
  return [...c.els, ...(await iconEl("question", X0, y + (h - s) / 2, s, T.accent)),
    text(prompt, bx + s / 2 + 14, y + 6, X1 - X0 - mw - s - 30, h - 12, 21, { bold: true, align: "center", valign: "middle" }),
    ...(await mascotEl("think", X1 - h - 4, y - 4, h + 8))];
}

/** Side content for question/table/chart slides; returns elements. */
async function side(s, x, y, w, h) {
  if (s.hints) {
    if (T.icons === false) return cardText(x, y, w, h, s.hints.map(v => `・${v}`).join("\n"), { tone: "primary", fs: 19, title: s.hintsTitle ?? "ヒント", valign: "top" });
    const c = card(x, y, w, h, "primary"), i = c.inner;
    return [...c.els, ...(await iconEl("bulb", i.x, i.y, 36, T.primary)),
      text(s.hintsTitle ?? "ヒント", i.x + 44, i.y, i.w - 44, 36, 22, { bold: true, color: T.ink, valign: "middle", heading: true }),
      text(s.hints.map(v => `・${v}`).join("\n"), i.x, i.y + 46, i.w, i.h - 46, 19)];
  }
  if (s.table) return tableEl(s.table, x, y, w, h);
  if (s.chart) return [chartEl(s.chart, x, y, w, h)];
  if (s.image) { const f = await figure(s.image, x, y, w, h, s.alt); return [f.el]; }
  if (s.body) return cardText(x, y, w, h, s.body, { tone: "primary", fs: 19, valign: "top" });
  return [];
}
function tableEl(t, x, y, w, h) {
  // Tolerate the small slips an AI makes (ragged rows, a highlight past the last row, sizes out of range): VHSlide rejects the whole file otherwise.
  const name = t.title ?? t.rows?.[0]?.[0] ?? "表";
  if (!Array.isArray(t.rows) || !t.rows.length || !t.rows.every(Array.isArray)) throw Error(`表「${name}」の rows は「行の配列」の配列にしてください。`);
  const cols = Math.max(...t.rows.map(row => row.length));
  if (t.rows.length > 12 || cols > 12 || !cols) throw Error(`表「${name}」は1〜12行・1〜12列にしてください（いま ${t.rows.length}行・${cols}列）。大きい表はページを分けてください。`);
  const rows = t.rows.map(row => Array.from({ length: cols }, (_, j) => String(row[j] ?? "").slice(0, 2000)));
  const rid = rows.map((_, i) => `r${i}`), cid = rows[0].map((_, j) => `c${j}`);
  const cells = {}, styles = {};
  rows.forEach((row, i) => row.forEach((v, j) => (cells[`${rid[i]}:${cid[j]}`] = v)));
  const hi = (t.highlight ?? []).filter(i => Number.isInteger(i) && i >= 0 && i < rows.length);
  if (hi.length !== (t.highlight ?? []).length) warn(`※ 表「${name}」の highlight（強調する行）に、ない行の番号がありました（行は見出しを0として 0〜${rows.length - 1}）。その番号は無視しました。`);
  for (const i of hi) for (let j = 0; j < cols; j++) styles[`${rid[i]}:${cid[j]}`] = { fill: T.accentSoft, bold: true, color: T.header === "chalk" ? "#1d1f23" : T.ink };
  const sizes = (list, ids) => Array.isArray(list) ? Object.fromEntries(list.slice(0, ids.length).map((v, k) => [ids[k], Number(v)]).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => [k, Math.min(8, Math.max(0.25, v))])) : undefined;
  const widths = sizes(t.widths, cid), heights = sizes(t.heights, rid);
  const headerLines = Math.max(...rows[0].map(v => v.split("\n").length));
  const fs = t.fontSize ?? Math.max(12, Math.min(18, Math.floor((h / (rows.length + headerLines - 1)) * 0.45), Math.floor((w / cols) / 5.2)));
  return [{
    id: nid("tb"), type: "table", x: r(x), y: r(y), w: r(w), h: r(h), fontSize: fs, color: "#1d1f23", fill: "#ffffff", stroke: T.muted, textAlign: t.align ?? "center",
    table: { rows: rid, columns: cid, header: t.header !== false, cells, ...(Object.keys(styles).length ? { styles } : {}),
      ...(widths && Object.keys(widths).length ? { widths } : {}),
      ...(heights && Object.keys(heights).length ? { heights } : headerLines > 1 ? { heights: { r0: Math.min(3, 0.8 + 0.6 * headerLines) } } : {}) },
  }];
}
function chartEl(c, x, y, w, h) {
  const hi = new Set((c.highlight ?? []).map(v => (typeof v === "number" ? v : c.data.findIndex(d => d[0] === v))));
  return {
    id: nid("c"), type: "chart", x: r(x), y: r(y), w: r(w), h: r(h),
    chart: { kind: c.type ?? "bar", title: c.title ?? "", showValues: c.showValues ?? true, showLegend: c.showLegend ?? (c.type === "pie"),
      series: c.data.map(([label, value, fixed], i) => ({ id: `d${i}`, label: String(label).slice(0, 60), value,
        color: fixed ? (fixed.startsWith("#") ? fixed : T[fixed]) : c.type === "pie" ? T.chart[i % T.chart.length] : hi.size ? (hi.has(i) ? T.accent : T.muted) : T.chart[0] })) },
  };
}
const source = (t, x, y, w) => text(t, x, y, w, 22, 12, { color: T.sub, min: 12 });

// ---------- slide kinds ----------
const kinds = {
  // 本文・古文・詩など、読ませる文章を縦書きで（国語）。右の行から読む。
  async passage(s, L, top) {
    const noteH = s.note ? 72 : 0;
    const c = card(X0, top, X1 - X0, BOTTOM - top - noteH - (noteH ? 10 : 0), s.tone ?? "plain"), b = c.inner;
    const paras = String(s.text).split("\n");
    let fs = s.fontSize ?? 32;
    const cols = f => paras.reduce((n, p) => n + Math.max(1, Math.ceil((p.length * f) / (b.h - 16))), 0);
    while (fs > 16 && cols(fs) * fs * 1.75 > b.w - 8) fs--;
    const w = Math.min(b.w, cols(fs) * fs * 1.75 + 16);
    const els = [...c.els, text(s.text, b.x + (b.w - w) / 2, b.y, w, b.h, fs, { vertical: true, noFit: true, font: s.font ?? T.passageFont ?? "shippori" })];
    if (s.note) els.push(...cardText(X0, BOTTOM - noteH, X1 - X0, noteH, s.note, { tone: "primary", fs: 18 }));
    return els;
  },
  async title(s, L) {
    const deco = !!(await backdrop("title"));
    const dark = deco ? T.decor.titleDark : T.header === "band" || T.header === "chalk";
    const els = deco ? [] : [rect(0, 0, W, H, dark ? (T.header === "chalk" ? T.bg : T.primary) : T.bg)];
    const fg = deco ? T.decor.titleInk ?? T.ink : dark ? (T.header === "chalk" ? T.ink : T.onPrimary) : T.ink;
    if (scene) {
      const width = s.image ? 516 : useMascot ? 570 : 842;
      const sub = s.subtitle ?? L.course ?? spec.course ?? "";
      const goal = s.goal ?? L.goal;
      const note = s.note ?? L.hour;
      if (sub) els.push(text(sub,54,58,width,40,18,{color:T.primary,bold:true,min:12}));
      els.push(text(s.title ?? L.title,54,goal?97:112,width,128,47,{color:T.ink,bold:true,valign:"middle",heading:true,min:22}));
      if (goal) els.push(...cardText(54,232,width,112,goal,{tone:"accent",fs:20,title:"学習の目標",valign:"top"}));
      if (note) els.push(text(note,54,352,width,46,16,{color:T.sub,min:12}));
      if (s.image) {
        const art=(await figure(s.image,589,44,327,327,s.alt)).el;
        art.y = r(44+(327-art.h)/2);
        els.push(art);
      } else els.push(...await mascotEl("happy",646,74,248));
      return els;
    }
    if (modern && (s.image || (T.paper && deco))) {
      const img = s.image;
      const width = img ? 458 : 566;
      if (img) {
        const art = (await figure(img,538,56,394,428,s.alt)).el;
        art.y = r((H-art.h)/2);
        els.push(art);
      } else els.push(...await mascotEl("happy",636,120,282));
      els.push(text(s.subtitle ?? spec.course ?? "",54,72,width,50,18,{color:fg,min:13}),
        text(s.title ?? L.title,54,127,width,140,48,{color:fg,bold:true,valign:"middle",heading:true,min:24}));
      if (s.goal ?? L.goal) els.push(...cardText(54,290,width,126,s.goal ?? L.goal,{tone:"accent",fs:21,title:"学習の目標",valign:"top"}));
      if (s.note ?? L.hour) els.push(text(s.note ?? L.hour,54,442,width,64,17,{color:fg,min:13}));
      return els;
    }
    if (!dark && !deco) els.push(rect(0, 0, 22, H, T.accent), { ...rect(700, 0, 260, 260, T.accentSoft, { shape: "circle" }) }, { ...rect(820, 400, 140, 140, T.primarySoft, { shape: "circle" }) });
    els.push(text(s.subtitle ?? spec.course ?? "", 64, 60, 720, 34, 20, { color: deco ? fg : dark ? T.line : T.sub }));
    els.push(text(s.title ?? L.title, 64, 104, 640, 120, 50, { color: fg, bold: true, valign: "middle", min: 30, heading: true }));
    if (s.goal ?? L.goal) els.push(...cardText(64, 244, 600, 120, s.goal ?? L.goal, { tone: "accent", fs: 22, title: "学習の目標", valign: "top" }));
    if (s.note ?? L.hour) els.push(text(s.note ?? L.hour, 64, 384, 640, 34, 18, { color: deco ? fg : dark ? T.line : T.sub })); // accent can vanish on a dark primary
    els.push(...(await mascotEl("happy", 712, 230, 200)));
    return els;
  },
  async task(s, _L, top) {
    const els = [...cardText(72, top + 60, 816, 170, s.text, { tone: "accent", fs: 30, bold: true, align: "center", heading: true })];
    if (T.icons !== false) els.push(...(await iconEl("flag", 46, top + 34, 64, T.accent)));
    if (s.clues) els.push(text(`手がかり：${s.clues.join("　")}`, 96, top + 250, 768, 40, 19, { color: T.sub, align: "center" }));
    els.push(...(await mascotEl("think", 415, top + 300, 130)));
    return els;
  },
  async question(s, _L, top) {
    const variant = s.variant ?? s._auto ?? "band";
    let els, y;
    if (variant === "bubble" && useMascot) { // big mascot with a speech bubble
      const bh = s.promptHeight ?? 96;
      els = [...(await mascotEl("think", X0 - 6, top - 4, bh + 16)),
        { ...rect(X0 + bh + 18, top, X1 - X0 - bh - 18, bh, T.surface, { shape: "bubble", stroke: T.accent, strokeWidth: 2 }), flipX: true },
        text(s.prompt, X0 + bh + 44, top + 6, X1 - X0 - bh - 70, bh - 26, 21, { bold: true, valign: "middle" })];
      y = top + bh + 14;
    } else {
      const bandH = s.promptHeight ?? 80;
      els = await ask(s.prompt, top, bandH);
      y = top + bandH + 14;
    }
    const h = BOTTOM - y;
    const fields = s.fields ?? (s.field ? [s.field] : []);
    const hasSide = s.hints || s.table || s.chart || s.image || s.body;
    const split = s.split ?? (s.hints || s.body ? 0.34 : 0.55);
    let fx = X0, fw = X1 - X0;
    if (hasSide) { const sw = (X1 - X0 - 16) * split; els.push(...(await side(s, X0, y, sw, h))); fx = X0 + sw + 16; fw = X1 - fx; }
    const gap = 14;
    if (s.stack) { // fields one above another; `share` gives each field's share of the height (e.g. [0.6, 0.4])
      const share = s.share ?? fields.map(() => 1 / fields.length);
      const free = h - gap * (fields.length - 1);
      let fy = y;
      fields.forEach((f, i) => { const fh = free * share[i]; els.push(field(f, fx, fy, fw, fh, s.fieldFont ?? 18)); fy += fh + gap; });
      return els;
    }
    // Side by side; `share` gives each field's share of the width (e.g. [0.62, 0.38]).
    const share = s.share ?? fields.map(() => 1 / fields.length);
    const free = fw - gap * (fields.length - 1);
    let fx2 = fx;
    fields.forEach((f, i) => { const w = free * share[i]; els.push(field(f, fx2, y, w, h, s.fieldFont ?? 19)); fx2 += w + gap; });
    return els;
  },
  async figure(s, _L, top) {
    const els = [];
    let y = top;
    if (s.lead) { els.push(text(s.lead, X0, y, X1 - X0, 56, 20)); y += 60; }
    const maxH = s.field ? (BOTTOM - y) * (s.imageShare ?? 0.56) : BOTTOM - y - 26;
    const f = await figure(s.image, X0, y, X1 - X0, maxH, s.alt);
    els.push(f.el); y += f.h + 2;
    if (s.source) { els.push(source(s.source, X0, y, X1 - X0)); y += 24; }
    if (s.field) els.push(field(s.field, X0, y + 4, X1 - X0, BOTTOM - y - 4, 20));
    return els;
  },
  async table(s, _L, top) {
    const els = [];
    let y = top;
    if (s.lead) { els.push(...cardText(X0, y, X1 - X0, 60, s.lead, { tone: "primary", fs: 17 })); y += 68; }
    const tw = s.field ? (X1 - X0) * (s.split ?? 0.58) : X1 - X0;
    const th = BOTTOM - y - (s.source ? 26 : 0);
    els.push(...tableEl(s.table ?? s, X0, y, tw, th));
    if (s.source) els.push(source(s.source, X0, y + th + 4, X1 - X0));
    if (s.field) els.push(field(s.field, X0 + tw + 16, y, X1 - X0 - tw - 16, th, 18));
    return els;
  },
  async chart(s, _L, top) {
    const els = [];
    const cw = (X1 - X0) * (s.split ?? 0.6);
    const ch = BOTTOM - top - (s.source ? 26 : 0);
    els.push(chartEl(s.chart, X0, top, cw, ch));
    if (s.source) els.push(source(s.source, X0, top + ch + 4, cw));
    const rx = X0 + cw + 18, rw = X1 - rx;
    if (s.field) els.push(field(s.field, rx, top, rw, BOTTOM - top, 18));
    else if (s.callout) {
      const ch2 = useMascot ? (BOTTOM - top) * 0.62 : BOTTOM - top;
      els.push(...cardText(rx, top, rw, ch2, s.callout, { tone: "accent", fs: 20, title: s.calloutTitle, valign: "middle" }));
      els.push(...(await mascotEl("idea", rx + rw / 2 - 70, top + ch2 + 10, Math.min(140, BOTTOM - top - ch2 - 10))));
    }
    return els;
  },
  async cards(s, _L, top) {
    const els = [];
    let y = top;
    if (s.lead) {
      const lw = X1 - X0 - (useMascot ? 100 : 0);
      els.push(text(s.lead, X0, y, lw, 70, 21, { valign: "middle" }), ...(await mascotEl("idea", X1 - 88, y - 4, 84)));
      y += 80;
    }
    const footH = s.footer ? 86 : 0;
    const variant = s.variant ?? s._auto ?? "grid";
    if (variant === "bento" && s.cards.length >= 3 && s.cards.length <= 5) { // one large tile + smaller tiles
      const gap = 14, area = BOTTOM - y - footH - (footH ? gap : 0);
      const bigW = (X1 - X0 - gap) * 0.46, restX = X0 + bigW + gap, restW = X1 - restX;
      const rest = s.cards.slice(1), rows = Math.ceil(rest.length / 2), rh = (area - gap * (rows - 1)) / rows;
      const place = (c, x, yy, w, hh, big) => {
        const k = card(x, yy, w, hh, c.tone ?? (big ? "accent" : "primary")); const inr = k.inner;
        els.push(...k.els, text(c.title, inr.x, inr.y, inr.w, big ? 50 : 36, big ? 32 : 22, { bold: true, color: T.accent, min: 16, heading: true }));
        const top2 = big ? 58 : 40, subH = c.sub ? 30 : 0;
        els.push(text(c.body ?? "", inr.x, inr.y + top2, inr.w, inr.h - top2 - subH, big ? 24 : s.bodySize ?? 18));
        if (c.sub) els.push(text(c.sub, inr.x, inr.y + inr.h - subH, inr.w, subH, s.subSize ?? 15, { color: T.sub, min: 12 }));
      };
      place(s.cards[0], X0, y, bigW, area, true);
      rest.forEach((c, i) => {
        const wide = rest.length % 2 === 1 && i === rest.length - 1;
        const cw = wide ? restW : (restW - gap) / 2;
        place(c, restX + (wide ? 0 : (i % 2) * (cw + gap)), y + Math.floor(i / 2) * (rh + gap), cw, rh, false);
      });
      if (s.footer) els.push(...cardText(X0, BOTTOM - footH, X1 - X0, footH, s.footer, { tone: "accent", fs: 19 }));
      return els;
    }
    const n = s.cards.length, cols = s.columns ?? (n <= 3 ? n : n === 4 ? 2 : 3), rows = Math.ceil(n / cols), gap = 14;
    const cw = (X1 - X0 - gap * (cols - 1)) / cols, ch = (BOTTOM - y - footH - (footH ? gap : 0) - gap * (rows - 1)) / rows;
    s.cards.forEach((c, i) => {
      const x = X0 + (i % cols) * (cw + gap), yy = y + Math.floor(i / cols) * (ch + gap);
      const k = card(x, yy, cw, ch, c.tone ?? "primary"); const inr = k.inner;
      els.push(...k.els, text(c.title, inr.x, inr.y, inr.w, 38, 24, { bold: true, color: T.accent, min: 16, heading: true }));
      const subH = c.sub ? 30 : 0;
      els.push(text(c.body ?? "", inr.x, inr.y + 42, inr.w, inr.h - 42 - subH, s.bodySize ?? (n <= 3 ? 25 : n <= 4 ? 22 : 19)));
      if (c.sub) els.push(text(c.sub, inr.x, inr.y + inr.h - subH, inr.w, subH, s.subSize ?? 15, { color: T.sub, min: 12 }));
    });
    if (s.footer) els.push(...cardText(X0, BOTTOM - footH, X1 - X0, footH, s.footer, { tone: "accent", fs: 19 }));
    return els;
  },
  async flow(s, _L, top) {
    const els = [];
    let y = top;
    if (s.lead) {
      els.push(text(s.lead, X0, y, X1 - X0 - (useMascot ? 100 : 0), 72, 21, { valign: "middle" }), ...(await mascotEl("idea", X1 - 88, y - 4, 84)));
      y += 86;
    }
    const n = s.items.length, gap = 24, cw = (X1 - X0 - gap * (n - 1)) / n;
    s.items.forEach((it, i) => {
      const x = X0 + i * (cw + gap);
      els.push(...cardText(x, y, cw, 66, it.top, { tone: "primary", fs: 23, bold: true, align: "center" }));
      els.push({ ...rect(x + cw / 2 - 24, y + 72, 48, 42, T.accent, { shape: "downArrow" }) });
      els.push(...cardText(x, y + 120, cw, 66, it.bottom, { tone: "accent", fs: 24, bold: true, align: "center" }));
      if (it.note) els.push(text(it.note, x, y + 192, cw, 40, 22, { align: "center" }));
    });
    if (s.footer) els.push(...cardText(X0, BOTTOM - 76, X1 - X0, 76, s.footer, { tone: "plain", fs: 19 }));
    return els;
  },
  async points(s, _L, top) {
    const els = [];
    const noteH = s.note ? 150 : 0;
    const n = s.items.length, gap = 10, rh = Math.min(118, (BOTTOM - top - noteH - (noteH ? 16 : 0) - gap * (n - 1)) / n);
    const keyFs = rh >= 100 ? 24 : rh >= 80 ? 21 : 19, bodyFs = rh >= 100 ? 22 : rh >= 80 ? 20 : 19;
    s.items.forEach(([k, v], i) => {
      const y = top + i * (rh + gap);
      els.push(...cardText(X0, y, 300, rh, k, { tone: "accent", fs: keyFs, bold: true, align: "center" }));
      els.push(text(v, X0 + 318, y, X1 - X0 - 318, rh, bodyFs, { valign: "middle" }));
    });
    if (s.note) els.push(...cardText(X0, BOTTOM - noteH, X1 - X0, noteH, s.note.body, { tone: "primary", fs: 17, title: s.note.title, valign: "top" }));
    return els;
  },
  async board(s, _L, top) {
    const els = [...cardText(X0, top, X1 - X0, 48, s.task, { tone: "plain", fs: 20, align: "center" })];
    const n = s.items.length, step = (BOTTOM - top - 64) / n;
    s.items.forEach(([head, body], i) => {
      const y = top + 64 + i * step;
      els.push(text(`○ ${head}`, X0 + 12, y, X1 - X0 - 140, 36, 24, { bold: true, heading: true }));
      els.push(text(body, X0 + 44, y + 38, X1 - X0 - 180, step - 44, 20, { color: T.accent }));
    });
    els.push(...(await mascotEl("idea", X1 - 104, BOTTOM - 104, 100)));
    return els;
  },
  async fields(s, _L, top) {
    const els = [];
    let y = top;
    if (s.prompt) { els.push(...(await ask(s.prompt, y, s.promptHeight ?? 64))); y += (s.promptHeight ?? 64) + 10; }
    if (s.keywords) { els.push(text(`キーワード：${s.keywords.join("・")}`, X0, y, X1 - X0, 28, 16, { color: T.sub })); y += 32; }
    const fields = s.fields ?? [s.field];
    const gap = 16, each = (X1 - X0 - gap * (fields.length - 1)) / fields.length;
    fields.forEach((f, i) => els.push(field(f, X0 + i * (each + gap), y, each, BOTTOM - y, s.fieldFont ?? 19)));
    return els;
  },
  /** Rubric table (観点 × A/B/C). With selfCheck, one A/B/C self-assessment field per criterion on the right. */
  async rubric(s, L, top) {
    const R = { ...(L.rubric ?? {}), ...(s.rubric ?? {}) };
    if (!R.criteria?.length) throw Error(`ルーブリックの観点（rubric.criteria）がありません: ${L.title}`);
    const levels = R.levels ?? ["A　十分満足できる", "B　おおむね満足できる", "C　努力を要する"];
    const marks = levels.map(l => l.trim().split(/[\s　]/)[0]);
    const els = [];
    let y = top;
    if (s.lead ?? R.lead) {
      els.push(...cardText(X0, y, X1 - X0, 52, s.lead ?? R.lead, { tone: "primary", fs: 18 }));
      y += 60;
    }
    const self = s.selfCheck;
    const tw = self ? (X1 - X0) * (s.split ?? 0.66) : X1 - X0;
    const rows = [["観点", ...levels], ...R.criteria.map(c => [c.name, ...c.levels])];
    els.push(...tableEl({ rows, align: "left", widths: [1.15, ...levels.map(() => 2)], fontSize: s.fontSize ?? R.fontSize ?? (self ? 12 : 16) }, X0, y, tw, BOTTOM - y));
    // Level headers in the accent tone; criterion names bold.
    const tb = els[els.length - 1];
    tb.table.styles = tb.table.styles ?? {};
    // Header row short; criterion rows grow with their longest description.
    const longest = R.criteria.map(c => Math.max(...c.levels.map(v => String(v).length)));
    const avg = longest.reduce((a, b) => a + b, 0) / longest.length;
    tb.table.heights = { r0: 0.45, ...Object.fromEntries(R.criteria.map((_, i) => [`r${i + 1}`, Math.min(2.5, Math.max(0.85, longest[i] / avg))])) };
    tb.table.columns.slice(1).forEach(c => (tb.table.styles[`r0:${c}`] = { fill: T.accentSoft, bold: true, color: "#1d1f23", textAlign: "center" }));
    tb.table.rows.slice(1).forEach(r => (tb.table.styles[`${r}:c0`] = { fill: T.primarySoft, bold: true, color: "#1d1f23" }));
    if (self) {
      const fx = X0 + tw + 14, fw = X1 - fx, n = R.criteria.length, gap = 10, fh = (BOTTOM - y - gap * (n - 1)) / n;
      R.criteria.forEach((c, i) => els.push(field({
        id: c.id ?? `self${i + 1}`, type: "single", label: `自己評価：${c.name}`, options: marks,
        ...(self === "public" ? { public: true } : {}),
      }, fx, y + i * (fh + gap), fw, fh, 16)));
    }
    return els;
  },
  /** Free layout (e.g. a paper worksheet rebuilt on one slide). Items are placed at slide coordinates.
   *  item.type: "field" (worksheet answer field) | "band" (coloured heading strip) | "text" | "card" | "chart" | "table" | "image" | "mascot".
   *  With the normal heading (header not false), keep items below the heading (y ≥ about 100).
   *  Colours may be #rrggbb or a theme key such as "primarySoft". */
  async form(s) {
    const col = c => (c && !c.startsWith("#") ? T[c] : c);
    const els = [];
    for (const it of s.items) {
      const t = it.type ?? (it.field ? "field" : "text");
      const before = els.length;
      if (t === "field") els.push(field(it.field, it.x, it.y, it.w, it.h, it.fontSize ?? s.fieldFont ?? 14, { stroke: col(it.stroke ?? s.stroke) }));
      else if (t === "band") els.push(rect(it.x, it.y, it.w, it.h, col(it.fill) ?? T.primarySoft), text(it.text, it.x + 6, it.y, it.w - 12, it.h, it.fontSize ?? 15, { bold: true, align: it.align ?? "center", valign: "middle", color: col(it.color) ?? T.ink, min: 12, heading: true, font: it.font }));
      else if (t === "app") els.push({ ...rect(it.x, it.y, it.w, it.h, col(it.fill) ?? "#ffffff", { shape: "rect", stroke: col(it.stroke) ?? T.line, strokeWidth: 1 }), embed: { url: it.url } });
      else if (t === "mascot") els.push(...(await mascotEl(it.pose ?? "idea", it.x, it.y, it.s ?? 48)));
      else if (t === "chart") els.push(chartEl(it.chart, it.x, it.y, it.w, it.h));
      else if (t === "table") els.push(...tableEl(it.table, it.x, it.y, it.w, it.h));
      else if (t === "image") els.push((await figure(it.image, it.x, it.y, it.w, it.h, it.alt)).el);
      else if (t === "card") els.push(...cardText(it.x, it.y, it.w, it.h, it.text, { tone: it.tone ?? "primary", fs: it.fontSize ?? 18, title: it.title, align: it.align, valign: it.valign ?? "top" }));
      else if (t === "shape") { // any VHSlide shape (bubble, cloud, arrow…) with optional text on top
        els.push({ ...rect(it.x, it.y, it.w, it.h, col(it.fill) ?? T.surface, { shape: it.shape ?? "rounded", stroke: col(it.stroke) ?? T.ink, strokeWidth: it.strokeWidth ?? 2 }),
          ...(it.flipX ? { flipX: true } : {}), ...(it.flipY ? { flipY: true } : {}), ...(it.opacity !== undefined ? { opacity: it.opacity } : {}) });
        if (it.text) { const p = it.pad ?? [0.12, 0.14, 0.12, 0.3]; // left, top, right, bottom as a share of the size
          els.push(text(it.text, it.x + it.w * p[0], it.y + it.h * p[1], it.w * (1 - p[0] - p[2]), it.h * (1 - p[1] - p[3]), it.fontSize ?? 20, { bold: it.bold ?? true, align: it.align ?? "center", valign: it.valign ?? "middle", color: col(it.color) ?? T.ink, heading: it.heading, font: it.font, vertical: it.vertical, noFit: it.vertical })); }
      }
      else els.push(text(it.text, it.x, it.y, it.w, it.h, it.fontSize ?? 18, { bold: it.bold, align: it.align, valign: it.valign ?? "middle", color: col(it.color) ?? T.ink, heading: it.heading, font: it.font, vertical: it.vertical, noFit: it.vertical }));
      if (it.link) for (const e of els.slice(before)) if (e.type !== "line") e.link = /^https?:\/\//.test(it.link) ? { url: it.link } : { slideId: it.link }; // web page, or another page (same deck)
    }
    return els;
  },
  /** Phase divider: big number, phase name, minutes and an optional line. Drawn without the heading strip. */
  async section(s) {
    const deco = !!(await backdrop("section"));
    const els = deco ? [] : [rect(0, 0, W, H, T.sectionBg ?? T.primary)];
    const fg = deco ? T.decor.sectionInk ?? T.sectionInk ?? T.onPrimary : T.sectionInk ?? T.onPrimary;
    if (scene) {
      els.push(text(String(s.number ?? ""),60,88,164,156,100,{bold:true,color:T.primary,valign:"middle"}),
        text(s.name ?? "",234,100,470,88,48,{color:T.ink,bold:true,heading:true,min:20,valign:"middle"}));
      if (s.minutes) els.push(text(s.minutes+"分",238,196,300,40,23,{color:T.primary}));
      if (s.lead) els.push(text(s.lead,70,254,820,82,22,{color:T.ink}));
      els.push(...await mascotEl("happy",726,74,172));
      return els;
    }
    if (T.card === "brutal" && !deco) els.push(rect(40, 40, W - 80, H - 80, T.ink), rect(46, 46, W - 92, H - 92, T.sectionBg ?? T.primary));
    els.push(text(String(s.number ?? ""), 80, 120, 220, 220, 120, { bold: true, color: deco ? T.decor.sectionNum ?? fg : T.sectionNum ?? fg, valign: "middle", noFit: true, heading: true }));
    els.push(text(s.name ?? "", 300, 150, 560, 80, 52, { bold: true, color: fg, valign: "middle", min: 28, heading: true }));
    if (s.minutes) els.push(text(`${s.minutes}分`, 304, 232, 300, 40, 24, { color: fg }));
    if (s.lead) els.push(text(s.lead, 304, 290, useMascot ? 440 : 560, 90, 22, { color: fg }));
    els.push(...(await mascotEl("happy", 760, 340, 150)));
    return els;
  },
  /** One message: a big number or word, its caption and an optional note. */
  async statement(s, _L, top) {
    const els = [];
    const k = card(X0 + 60, top + 20, X1 - X0 - 120, BOTTOM - top - (s.note ? 120 : 40), s.tone ?? "plain"); els.push(...k.els);
    const i = k.inner;
    els.push(text(s.big, i.x, i.y + 10, i.w, i.h * 0.6, s.bigSize ?? 96, { bold: true, color: T.accent, align: "center", valign: "middle", min: 40, heading: true }));
    els.push(text(s.caption ?? "", i.x, i.y + i.h * 0.62, i.w, i.h * 0.36, 26, { bold: true, align: "center", valign: "top" }));
    if (s.note) els.push(...cardText(X0, BOTTOM - 90, X1 - X0, 90, s.note, { tone: "primary", fs: 19 }));
    els.push(...(await mascotEl("idea", X1 - 96, top + 4, 90)));
    return els;
  },
  /** Two things side by side with a VS badge; optional answer field below. */
  async compare(s, _L, top) {
    const els = [];
    let y = top;
    if (s.prompt) { els.push(...(await ask(s.prompt, y, s.promptHeight ?? 64))); y += (s.promptHeight ?? 64) + 12; }
    const fh = s.field ? (s.fieldHeight ?? 120) : 0, area = BOTTOM - y - (fh ? fh + 12 : 0);
    const gap = 70, cw = (X1 - X0 - gap) / 2;
    // Body text grows with the free space (the user prefers large text that fills the page); text() still shrinks to fit.
    const nLines = Math.max(...[s.left, s.right].map(sd => sd.items ? sd.items.length : String(sd.body ?? "").split("\n").length), 1);
    const cmpFs = s.bodySize ?? Math.max(20, Math.min(28, Math.floor((area - 90) / (nLines * 1.8))));
    [s.left, s.right].forEach((side2, i) => {
      const x = X0 + i * (cw + gap);
      const k = card(x, y, cw, area, i ? "primary" : "accent"); const inr = k.inner;
      els.push(...k.els, text(side2.title, inr.x, inr.y, inr.w, 44, 28, { bold: true, color: T.ink, align: "center", heading: true }));
      const body = side2.items ? side2.items.map(v => `・${v}`).join("\n") : side2.body ?? "";
      els.push(text(body, inr.x, inr.y + 52, inr.w, inr.h - 52, cmpFs));
    });
    els.push(rect(X0 + cw + 9, y + area / 2 - 26, 52, 52, T.accent, { shape: "circle" }), text("VS", X0 + cw + 9, y + area / 2 - 26, 52, 52, 18, { bold: true, color: T.onAccent, align: "center", valign: "middle", noFit: true }));
    if (s.field) els.push(field(s.field, X0, BOTTOM - fh, X1 - X0, fh, 17));
    return els;
  },
  /** Numbered steps from left to right with arrows; optional field below. */
  async steps(s, _L, top) {
    const els = [];
    let y = top;
    if (s.lead) { els.push(text(s.lead, X0, y, X1 - X0 - (useMascot ? 100 : 0), 56, 20, { valign: "middle" }), ...(await mascotEl("idea", X1 - 80, y - 6, 72))); y += 64; }
    const fh = s.field ? (s.fieldHeight ?? 110) : 0, area = BOTTOM - y - (fh ? fh + 12 : 0);
    const n = s.items.length, gap = 30, cw = (X1 - X0 - gap * (n - 1)) / n;
    s.items.forEach((it, i) => {
      const x = X0 + i * (cw + gap);
      const ch = Math.min(area - 26, 250);
      const k = card(x, y + 26, cw, ch, "primary"); els.push(...k.els);
      els.push(rect(x + cw / 2 - 26, y, 52, 52, T.accent, { shape: "circle" }), text(String(i + 1), x + cw / 2 - 26, y, 52, 52, 24, { bold: true, color: T.onAccent, align: "center", valign: "middle", noFit: true }));
      els.push(text(it.title, x + 12, y + 64, cw - 24, 40, 21, { bold: true, align: "center", heading: true }));
      if (it.body) els.push(text(it.body, x + 12, y + 108, cw - 24, ch - 94, 19, { align: "center" }));
      if (i < n - 1) els.push({ ...rect(x + cw + 4, y + 26 + ch / 2 - 12, gap - 8, 24, T.accent, { shape: "arrow" }) });
    });
    if (s.field) els.push(field(s.field, X0, BOTTOM - fh, X1 - X0, fh, 17));
    return els;
  },
  /** Quiz: big choice tiles (A–D) and a single-choice answer field with a reason. */
  async quiz(s, _L, top) {
    // The answer field itself is the set of choices, shown large: no duplicated wording on the slide,
    // and the answer list / tallies / CSV keep the full text of each choice. variant "tiles" adds big tiles on the left.
    const els = await ask(s.prompt, top, s.promptHeight ?? 70);
    const y = top + (s.promptHeight ?? 70) + 14, labels = "ABCD";
    const options = s.choices.map((c, i) => `${labels[i]}　${c}`.slice(0, 100));
    let fx = X0;
    if ((s.variant ?? "field") === "tiles") {
      const n = s.choices.length, cols = n <= 2 ? n : 2, rows = Math.ceil(n / cols), gap = 14;
      const tw = (X1 - X0) * 0.56, th = (BOTTOM - y - gap * (rows - 1)) / rows, cw = (tw - gap * (cols - 1)) / cols;
      const fills = T.tiles ?? [T.accentSoft, T.primarySoft, T.accentSoft, T.primarySoft];
      s.choices.forEach((c, i) => {
        const x = X0 + (i % cols) * (cw + gap), yy = y + Math.floor(i / cols) * (th + gap);
        if (T.card === "brutal") els.push(rect(x + 6, yy + 6, cw - 6, th - 6, T.ink), rect(x, yy, cw - 6, th - 6, T.ink), rect(x + 3, yy + 3, cw - 12, th - 12, fills[i % fills.length]));
        else els.push(rect(x, yy, cw, th, fills[i % fills.length], { shape: T.card === "bento" ? "rounded" : "rect" }));
        els.push(text(options[i], x + 18, yy, cw - 36, th - 6, 26, { bold: true, valign: "middle", min: 16 }));
      });
      fx = X0 + tw + 16;
    }
    els.push(field({ id: s.id, label: s.label ?? "答え", type: "single", options, reason: s.reason ?? true, public: s.public ?? true, hideLabel: s.hideLabel, optionsVertical: s.optionsVertical ?? true },
      fx, y, X1 - fx, BOTTOM - y, s.fieldFont ?? (fx === X0 ? 24 : 16)));
    return els;
  },
  async custom(s) { return s.elements.map(e => ({ ...e, id: e.id ?? nid("x") })); },
};

// ---------- assemble ----------
const slides = [], sheets = [], routes = [];
const lessons = spec.lessons;
if (!Array.isArray(lessons) || !lessons.length) throw Error("lessons が必要です。");
const multiSheet = layout === "phase-grid" && lessons.length > 1;
if (!multiSheet) sheets.push({ id: "main", name: spec.sheetName ?? spec.title, rowLabels: {} });

const variety = {};

// Lesson identity: in a multi-lesson deck each lesson gets its own accent colour, a coloured edge and a "第N時" mark,
// so pupils (and the map's thumbnails) show at a glance which lesson a page belongs to. spec.lessonMarks: false turns it off.
const lessonMarks = spec.lessonMarks ?? lessons.length > 1;
const LESSON_COLORS = [T.accent, "#2f8f6f", "#3b6fc0", "#c08a1e", "#8a55b0", "#d0607e", "#4f8f3c", "#d07a2c", "#1f8fa8", "#7a6a4a"];
const baseLook = { accent: T.accent, accentSoft: T.accentSoft, onAccent: T.onAccent, mascot: T.mascot };
for (const [li, L] of lessons.entries()) {
  selectCharacter(L);
  selectScene(L);
  await backdrop("content");
  const mark = lessonMarks ? { color: L.color ?? LESSON_COLORS[li % LESSON_COLORS.length], label: L.mark ?? `第${li + 1}時` } : undefined;
  if (mark) {
    Object.assign(T, { accent: mark.color, accentSoft: mix(mark.color, "#ffffff", 0.86), onAccent: "#ffffff", mascot: { ...baseLook.mascot, wrap: mark.color, think: mark.color } });

  }
  ws = { deckId: globalThis.crypto.randomUUID(), worksheetId: globalThis.crypto.randomUUID(), fields: [], sectionIds: [], section: "" };
  const sheetId = multiSheet ? `lesson-${li + 1}` : "main";
  if (multiSheet) sheets.push({ id: sheetId, name: (L.short ?? L.title).slice(0, 80), rowLabels: {} });
  const sheet = sheets.find(s => s.id === sheetId);
  const lessonSlides = [];
  let col = 0;
  for (const [pi, P] of L.phases.entries()) {
    const row = layout === "lesson-rows" ? li : pi;
    if (layout === "phase-grid") { sheet.rowLabels[String(row)] = P.name; col = 0; }
    else sheet.rowLabels[String(row)] = (L.short ?? L.title).slice(0, 80);
    ws.section = P.name;
    // A phase divider before each phase (except the first, which follows the title) unless turned off.
    const sectionOn = (L.sectionSlides ?? spec.sectionSlides ?? true) && pi > 0;
    const phaseSlides = sectionOn ? [{ kind: "section", number: pi + 1, name: P.name, minutes: P.minutes, lead: P.lead, title: `${P.name}（区切り）`, notes: P.notes }, ...P.slides] : P.slides;
    for (const [si, S] of phaseSlides.entries()) {
      if (!kinds[S.kind]) throw Error(`未知のスライド種類: ${S.kind}（使えるのは ${Object.keys(kinds).filter(k => k !== "custom").join("・")}）`);
      // Variety: when no variant is given, alternate layouts of repeated kinds so pages do not all look alike.
      if (!S.variant && (spec.variety ?? true)) {
        const cycle = { question: ["band", "bubble"], cards: ["grid", "bento"] }[S.kind];
        if (cycle) S._auto = cycle[(variety[S.kind] = (variety[S.kind] ?? -1) + 1) % cycle.length];
      }
      // Navigation buttons (e.g. "学習マップへ" on every mission page of a self-paced unit): S.buttons, or the lesson's mapButton.
      const buttons = S.buttons ?? (L.mapButton && S.mapButton !== false && S.id !== L.mapButton.to && S.kind !== "title" && S.kind !== "section" ? [L.mapButton] : []);
      const meta = buttons.length ? undefined : (si === 0 || (sectionOn && si === 1)) && P.minutes ? `${P.name} ${P.minutes}分` : P.name;
      let els, top = 0;
      if (S.kind === "title") els = await kinds.title(S, L);
      else if (S.kind === "section" || S.header === false) els = await kinds[S.kind](S, L, 0); // the slide draws its own heading
      else {
        const h = header(S.tag ?? P.name, S.heading ?? S.title ?? "", meta);
        if (scene && buttons.length) {
          const room = W - 194 - buttons.reduce((n,b)=>n+(b.w??150)+8,0);
          if (room < 150) throw Error("移動ボタンの幅を減らしてください");
          h.els[1] = text(S.heading ?? S.title ?? "",180,6,room,62,29,{bold:true,heading:true,color:T.ink,valign:"middle",min:16});
        }
        top = h.top;
        els = [...h.els, ...(await kinds[S.kind](S, L, top))];
      }
      buttons.forEach((b, k) => {
        const bw = b.w ?? 150, bx = W - 14 - (k + 1) * bw - k * 8, by = b.y ?? 14;
        els.push({ ...rect(bx, by, bw, 38, b.fill ?? T.accent, { shape: "rounded", stroke: "#ffffff", strokeWidth: 2 }), link: { slideId: b.to } },
          { ...text(b.text, bx, by, bw, 38, b.fontSize ?? 15, { color: b.color ?? T.onAccent, bold: true, align: "center", valign: "middle", min: 12 }), link: { slideId: b.to } });
      });
      const bdKind = S.backdropKind ?? (S.kind === "title" ? "title" : S.kind === "section" ? "section" : (S.header === false || (scene && buttons.length)) ? "plain" : "content");
      const bd = S.backdrop ? (await loadImg(S.backdrop)).src : S.backdrop === false ? undefined : await backdrop(bdKind);
      if (bd) els.unshift({ id: nid("bg"), type: "image", x: 0, y: 0, w: W, h: H, src: bd, altText: "" });
      if (mark) els.splice(bd ? 1 : 0, 0, rect(0, 0, 20, H, mark.color)); // coloured left edge
      if (mark && S.kind === "title") els.push(rect(64, 10, 170, 44, mark.color, { shape: "rounded" }), text(mark.label, 64, 10, 170, 44, 24, { color: "#ffffff", bold: true, align: "center", valign: "middle", noFit: true, heading: true }));
      else if (mark && S.kind !== "section") els.push(rect(W - 116, H - 22, 100, 20, mark.color, { shape: "rounded" }), text(mark.label, W - 116, H - 22, 100, 20, 12, { color: "#ffffff", bold: true, align: "center", valign: "middle", noFit: true }));
      const slide = {
        id: S.id ?? `L${li + 1}-${row}-${col}`, x: col, y: row, title: (S.title ?? S.heading ?? (S.kind === "section" ? `${S.name ?? ""}（区切り）` : S.kind)).slice(0, 200),
        background: T.bg, elements: els.filter(Boolean),
        ...(sheets.length > 1 || multiSheet ? { sheetId } : {}),
        ...(S.notes ? { speakerNotes: S.notes } : {}),
      };
      slides.push(slide); lessonSlides.push(slide); col++;
    }
  }
  // Worksheet overview at the end of the lesson.
  if (ws.fields.length && (L.worksheet?.summarySlide ?? true)) {
    const row = layout === "lesson-rows" ? li : L.phases.length - 1;
    const sections = ws.sectionIds.map((t, i) => ({ id: `s${i + 1}`, title: t }));
    const h = header("ワークシート", "自分の回答を見直そう", "ふり返り");
    const slide = {
      id: `L${li + 1}-ws`, x: col, y: row, title: "ワークシート全体", background: T.bg,
      ...(multiSheet ? { sheetId } : {}),
      speakerNotes: "各ページの入力欄と同じワークシートの全体表示。提出前の見直しや家庭学習に使う。",
      elements: [...(backdrops.content ? [{ id: nid("bg"), type: "image", x: 0, y: 0, w: W, h: H, src: backdrops.content, altText: "" }] : []), ...h.els, {
        id: nid("ws"), type: "shape", shape: "rounded", x: X0, y: h.top, w: X1 - X0, h: BOTTOM - h.top, fill: "#ffffff", stroke: T.accent, strokeWidth: 2, formFontSize: 16,
        worksheet: { deckId: ws.deckId, worksheetId: ws.worksheetId, title: (L.worksheet?.title ?? `${L.title} ワークシート`).slice(0, 200), description: L.worksheet?.description ?? "各ページの入力欄と同じ回答です。ここからまとめて見直し・修正できます。", sections, fields: ws.fields },
      }, ...(mark ? [rect(0, 0, 20, H, mark.color), rect(W - 116, H - 22, 100, 20, mark.color, { shape: "rounded" }), text(mark.label, W - 116, H - 22, 100, 20, 12, { color: "#ffffff", bold: true, align: "center", valign: "middle", noFit: true })] : [])],
    };
    slides.push(slide);
  }
  if (ws.fields.length > 40) throw Error(`1つのワークシートの入力欄は40個までです（${L.title}: ${ws.fields.length}）`);
  if (mark) Object.assign(T, baseLook);
  routes.push({ id: `route-${li + 1}`, name: (L.routeName ?? `${L.short ?? L.title}（授業の流れ）`).slice(0, 80), slides: lessonSlides.map(s => s.id) });
}

const deck = {
  version: 1, title: spec.title.slice(0, 200), sheets, slides,
  ...(multiSheet ? { activeSheetId: sheets[0].id } : {}),
  routes: routes.slice(0, 30),
};
// VHSlide rejects elements that leave the 960×540 page or are smaller than 20px.
for (const p of slides) for (const e of p.elements)
  if (!(e.x >= 0 && e.x <= W && e.y >= 0 && e.y <= H && e.w >= 20 && e.h >= 20 && e.x + e.w <= W + 0.1 && e.y + e.h <= H + 0.1))
    throw Error(`範囲外の要素: ${p.id} ${e.type} (${e.x},${e.y},${e.w},${e.h})`);
// Every sheet needs a (0,0) page; with slides on sheets, the top level also needs one at (0,0).
const slideIds = new Set(slides.map(p => p.id));
if (slideIds.size !== slides.length) throw Error(`ページの id が重複しています: ${[...new Set(slides.map(p => p.id).filter((v, i, a) => a.indexOf(v) !== i))].join("、")}`);
for (const p of slides) for (const e of p.elements)
  if (e.link?.slideId && !slideIds.has(e.link.slideId)) throw Error(`リンク先のページ「${e.link.slideId}」がありません（${p.title}）。ページの id を確かめてください。`);
for (const s of sheets) if (!slides.some(p => (p.sheetId ?? "main") === s.id && p.x === 0 && p.y === 0)) throw Error(`シート「${s.name}」の左上(0,0)にページがありません。`);
return deck;
}
