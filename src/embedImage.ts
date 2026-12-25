import { DRAWING_FLAT_MAX, LEGACY_JPEG_PATTERN } from "./drawingScene";

// 画像欄の手描きキャンバスと同じ比率。アプリの画像はこの中に収めて
// 白い余白を付ける（欄で開き直しても伸び縮みしない）。
const W = 960,
  H = 540;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("画像を読み込めませんでした。"));
    image.src = src;
  });
}

/**
 * アプリから届いた画像（PNG/JPEG の data URL）を、画像欄の保存形式
 * （JPEG の data URL、既存の上限以内）に変換する。縮小はするが、
 * 上限に収まらないときは例外にする（切り詰めない）。
 */
export async function embedImageToAnswer(src: string): Promise<string> {
  const image = await load(src);
  if (!image.width || !image.height)
    throw new Error("画像を読み込めませんでした。");
  let width = W,
    height = H;
  for (let step = 0; step < 6; step++) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / image.width, height / image.height);
    const w = image.width * scale,
      h = image.height * scale;
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    for (const quality of [0.82, 0.7, 0.55, 0.4]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= DRAWING_FLAT_MAX && LEGACY_JPEG_PATTERN.test(data))
        return data;
    }
    width = Math.round(width * 0.8);
    height = Math.round(height * 0.8);
  }
  throw new Error("画像を保存できる大きさに縮小できませんでした。");
}
