// 教科名、既定キー、単元ごとの候補。具体的な単元を優先する。
export const subjects = [
  [/国語|書写|現代文|古典探究|言語文化/, "book", [
    [/漢文|漢詩|論語/, "bunjin"], [/平安|源氏物語|枕草子/, "heian"], [/古文|古典|短歌|俳句|和歌/, "scroll"], [/毛筆|書写|書道/, "brush"], [/手紙|伝え合|作文/, "letter"], [/漢字|語彙|辞典|文法/, "dictionary"]]],
  [/算数|数学/, "cube", [
    [/空間|立体|体積|表面積/, "cube"], [/角度|三角|平面|作図|図形|合同|相似|円周/, "triangle"], [/分数|割合|確率|百分率/, "pie"], [/関数|比例|資料|統計|データ|グラフ/, "graph"]]],
  [/社会|地理|歴史|公民|日本史|世界史|公共|政治|経済/, "globe", [
    [/地理|地形|気候|地図/, "globe"], [/平安/, "heian"], [/戦国|江戸|武士|鎌倉|室町/, "helmet"], [/公民|政治|法律|裁判|国会|選挙|憲法|公共/, "court"], [/経済|金融|市場|税金/, "wallet"], [/交通|まちたんけん|地域探検/, "bus"], [/歴史|日本史|世界史|時代|古代|文明/, "scroll"]]],
  [/理科|物理|化学|生物(?!育成)|地学|科学と人間生活/, "flask", [
    [/電磁|磁界|磁石/, "magnet"], [/電気|電流|回路|光の|電圧/, "bulb"], [/天体|太陽|宇宙|星座|惑星|月の/, "planet"], [/細胞|顕微鏡|微生物/, "microscope"], [/火山|地震|地層|岩石|大地/, "volcano"], [/天気|気象|雲|前線/, "cloud"], [/結晶|雪/, "snow"], [/水の|水溶液|状態変化|蒸発/, "drop"], [/昆虫|こん虫|チョウ|変態/, "butterfly"], [/種子|発芽|芽生え/, "sprout"], [/花の|受粉/, "flower"], [/植物|光合成/, "sprout"], [/動物|海洋|生態系/, "whale"], [/生物/, "microscope"]]],
  [/外国語|英語|英会話|English/i, "speech", [
    [/旅行|道案内|空港|travel|airport/i, "plane"], [/国際|文化|世界/, "globe"], [/手紙|メール|書く|write/i, "letter"], [/単語|辞書|語彙|文法|過去形/, "dictionary"]]],
  [/音楽|器楽/, "note", [[/歌唱|合唱|歌おう/, "frog"], [/リズム|打楽器|拍子/, "drum"], [/ギター|弦楽器|コード/, "guitar"]]],
  [/美術|図画工作|図工|工芸/, "palette", [[/彫刻|粘土|陶芸|立体/, "vase"], [/写真|映像|動画/, "camera"], [/素描|デッサン|スケッチ/, "pencil"]]],
  [/保健|体育/, "shoe", [[/サッカー|フットサル/, "soccer"], [/バスケ/, "basketball"], [/水泳|水遊び/, "drop"], [/ダンス|表現運動/, "note"], [/^保健$|保健分野|健康|病気|けが|傷害|心身|思春期|応急|感染|薬物/, "heart"]]],
  [/家庭|家政/, "onigiri", [[/被服|衣服|衣生活|裁縫|縫|布/, "thread"], [/住居|住まい|住生活/, "house"], [/消費|契約|家計|購入と支払/, "wallet"], [/成長|発達/, "hiyoko"], [/幼児|保育|乳児|子育て/, "bear"], [/生鮮|食品|栄養|野菜/, "ninjin"]]],
  [/技術|情報科|情報[ⅠⅡ12]|^情報$/, "wrench", [[/計測・制御|計測と制御|ロボ|プログラ|アルゴリズム/, "robot"], [/生物育成|栽培|作物/, "sprout"], [/伝統工芸/, "kokeshi"], [/木材|木工|かんな/, "planeiron"], [/電気|電力|エネルギー変換|回路|通信|ネットワーク|デジタル|情報の技術/, "chip"]]],
  [/生活科|^生活$/, "acorn", [[/探検|たんけん|通学/, "bus"], [/栽培|育て|アサガオ/, "flower"], [/冬|ふゆ/, "snow"], [/虫/, "butterfly"]]],
  [/道徳|倫理/, "heart", [[/友情|友達|対話|相互理解/, "speech"], [/自然|命|生命/, "sprout"], [/規則|公正/, "court"]]],
  [/総合|探究/, "lens", [[/進路|キャリア/, "compass"], [/環境|国際/, "globe"], [/発表|交流/, "speech"]]],
  [/特別活動|特活|学活|学級活動|学級会|生徒会|児童会|ホームルーム/, "speech", [[/進路|キャリア/, "compass"], [/遠足|修学旅行|校外学習/, "bus"], [/運動会|体育祭/, "shoe"]]]
];

export function chooseMascot(spec, lesson) {
  const unit = [lesson.unit,lesson.title,lesson.short,spec.unit,spec.title].filter(Boolean).join(" ");
  const subject = lesson.subject || spec.subject || lesson.course || spec.course || "";
  const find = s => subjects.find(([re]) => re.test(s));
  const group = find(subject) ?? find(unit);
  if (!group) return "book";
  const [,fallback,rules] = group;
  return rules.find(([re]) => re.test(unit))?.[1] ??
    rules.find(([re]) => re.test(subject))?.[1] ?? fallback;
}
