#!/usr/bin/env node
// Offline readiness and built-in sample smoke test. No downloads or persistent changes.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {fileURLToPath} from "node:url";
import {svgToPng, getLastRenderer} from "./render.mjs";
const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (command, args) => spawnSync(command, args, { encoding: "utf8", timeout: 120000 });
const pillow = run("python3", ["-c", "import PIL"]).status === 0;
let renderer = null;
try {
  await svgToPng('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#169bcc"/></svg>', {scale:1, type:"webp"});
  renderer = getLastRenderer();
} catch {}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vhslide-setup-"));
let ready = false;
try {
  const out = path.join(tmp, "sample.vhslide.json");
  const build = run(process.execPath, [path.join(skill, "scripts/build-deck.mjs"), path.join(skill, "examples/nutrition.spec.json"), out, "--layout", "lesson-rows", "--theme", "natural"]);
  if (build.status !== 0) throw Error((build.stderr || build.stdout || "ビルド失敗").slice(0,1000));
  const deck = JSON.parse(fs.readFileSync(out,"utf8"));
  const backgrounds = deck.slides.filter(s=>{
    const e=s.elements[0];
    return e?.type==="image" && e.id?.startsWith("bg-") && e.x===0 && e.y===0 && e.w===960 && e.h===540 && e.src?.startsWith("data:image/");
  }).length;
  const val=run(process.execPath,[path.join(skill,"scripts/validate.mjs"),out]);
  console.log(val.stdout || val.stderr);
  console.log("Node.js:",process.version,"Pillow:",pillow?"あり":"なし","SVG描画:",renderer??"なし");
  console.log("背景の入ったページ "+backgrounds+"/"+deck.slides.length);
  ready = val.status===0;
  console.log(ready?(backgrounds===deck.slides.length?"SETUP: OK（背景まで使えます）":"SETUP: OK（ただし背景が不足）"):"SETUP: 読み込み検査失敗");
} catch(e){ console.error("SETUP: "+e.message); }
finally {fs.rmSync(tmp,{recursive:true,force:true});}
process.exit(ready?0:1);
