import { chooseMascot } from "./subjects.mjs";

// Scenes are a lesson property. Only bundled identifiers may select files.
export const scenes = {
  farm:    ["#326442","ninjin"],
  kitchen: ["#8d4726","onigiri"],
  sewing:  ["#9b4063","thread"],
  home:    ["#855134","house bear hiyoko"],
  town:    ["#8e4136","wallet bus court"],
  wood:    ["#794523","planeiron wrench"],
  digital: ["#125672","robot chip"],
  garden:  ["#35642b","sprout flower acorn butterfly"],
  lab:     ["#11665f","microscope flask magnet bulb"],
  sky:     ["#39467c","planet"],
  water:   ["#126482","drop whale snow cloud"],
  earth:   ["#934320","volcano"],
  math:    ["#284f8b","cube graph triangle pie"],
  library: ["#70422d","book dictionary letter bunjin"],
  classic: ["#883929","scroll brush heian helmet kokeshi"],
  world:   ["#155e75","plane globe compass lens"],
  music:   ["#654079","note guitar drum frog"],
  art:     ["#943d53","palette pencil camera vase"],
  sport:   ["#983f1b","soccer basketball shoe"],
  friends: ["#924061","heart speech blob"]
};
const byMascot = new Map(Object.entries(scenes).flatMap(([id,[,keys]]) =>
  keys.split(" ").map(key=>[key,id])));

export function chooseScene(spec, lesson, mascot) {
  const pref = lesson.backgroundSet ?? spec.backgroundSet ?? "auto";
  if (pref === false || pref === "theme") return null;
  if (pref !== "auto") {
    if (typeof pref !== "string" || !Object.hasOwn(scenes,pref))
      throw Error("未知の背景セット: "+String(pref));
    return pref;
  }
  const unit = [lesson.unit, lesson.title, lesson.short, spec.unit].filter(Boolean).join(" ");
  const subject = lesson.subject || spec.subject || lesson.course || spec.course || "";
  // Distinguish units that share a guide character.
  if (/理科|地学/.test(subject) && /地震|火山|地層|大地/.test(unit)) return "earth";
  if (/技術|情報/.test(subject) && /プログラ|ロボ|計測|制御|ネットワーク|回路/.test(unit)) return "digital";
  if (/家庭/.test(subject) && /調理|献立|炊飯|食事の準備/.test(unit)) return "kitchen";
  if (/家庭/.test(subject) && /生鮮|食品の選択|野菜/.test(unit)) return "farm";
  if (/英語|外国語/.test(subject) && /speech|letter|dictionary/.test(mascot)) return "world";
  if (/道徳|特活|学活|学級活動/.test(subject) && /speech|heart/.test(mascot)) return "friends";
  return byMascot.get(mascot) ?? byMascot.get(chooseMascot(spec,lesson)) ?? "library";
}
