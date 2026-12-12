/**
 * Builds a VHSlide deck from a validated LessonSpec. Ported from the
 * lesson-builder skill's lesson.ts, with three changes: IDs are
 * deterministic (derived from the spec content, so the same spec
 * builds the same bytes anywhere), images arrive as name + bytes
 * instead of file paths, and problems are reported as structured
 * LessonErrors. Image blocks without an asset become frames —
 * placeholder shapes the teacher fills in after import.
 */
import { parseDeck, serializeDeck } from "../model";
import type { Deck, Element, Slide } from "../model";
import { parseWorksheet } from "../worksheets";
import type { WorksheetDefinition, WorksheetField } from "../worksheets";
import { chartColors, parseChart } from "../chartData";
import { ENGINE_VERSION, LessonSpecError } from "./types";
import type {
  BuildReport,
  LessonAssets,
  LessonError,
  LessonFrame,
  LessonSpec,
} from "./types";
import { MAX_IMAGE_BYTES } from "./validate";
import { deterministicUuid, specSeed } from "./normalize";

const W = 960;
const H = 540;
const MARGIN = 40;
const CONTENT_W = W - MARGIN * 2;
const INK = "#173d38";
const BODY = "#2f3b34";
const BOX_FILLS = [
  "#e8f1e6",
  "#e6eef7",
  "#fdf3e0",
  "#f9e8ee",
  "#ece8f7",
  "#e4f2ee",
];

export function imageSize(
  buf: Uint8Array,
): { w: number; h: number } | null {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (
    buf.length > 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  )
    return { w: view.getUint32(16), h: view.getUint32(20) };
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xcc)
        return { w: view.getUint16(i + 7), h: view.getUint16(i + 5) };
      i += 2 + view.getUint16(i + 2);
    }
  }
  return null;
}

export function imageMime(buf: Uint8Array): string | null {
  if (buf.length > 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return "image/png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (
    buf.length > 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  )
    return "image/webp";
  if (buf.length > 4 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46)
    return "image/gif";
  return null;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk)
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export type BuildOptions = {
  /** What to do when an image block names an asset that is absent:
   * "frame" (default) turns it into a frame; "error" reports
   * IMAGE_MISSING. Package imports validate beforehand, so this is a
   * safety net for direct callers. */
  missingImage?: "frame" | "error";
};

export function buildLesson(
  spec: LessonSpec,
  assets: LessonAssets = new Map(),
  options: BuildOptions = {},
): { deck: Deck; report: BuildReport } {
  const warnings: string[] = [];
  const errors: LessonError[] = [];
  const seed = specSeed(spec);
  const fileDeckId = deterministicUuid(`${seed}:deck`);
  const worksheetId = deterministicUuid(`${seed}:worksheet`);
  let slideIndex = 0;
  let counter = 0;
  const nextId = () => deterministicUuid(`${seed}:e:${slideIndex}:${counter++}`);

  // --- worksheet definition (sections in first-appearance order) ---
  const sectionTitles: string[] = [];
  for (const f of spec.worksheet.fields)
    if (f.section && !sectionTitles.includes(f.section))
      sectionTitles.push(f.section);
  if (sectionTitles.length) {
    const missing = spec.worksheet.fields.filter((f) => !f.section);
    if (missing.length)
      errors.push({
        code: "SECTION_INCOMPLETE",
        path: "worksheet.fields",
        message: `セクションを使う場合、全項目にセクションが必要です。未指定: ${missing.map((f) => f.id).join(", ")}`,
        actual: missing.map((f) => f.id).join(", "),
        aiHint: `Fields without a section: ${missing.map((f) => f.id).join(", ")}. Give every field a section or remove sections entirely.`,
      });
  }
  const sectionId = (title: string) => `sec${sectionTitles.indexOf(title) + 1}`;
  const fields: WorksheetField[] = spec.worksheet.fields.map((f) => ({
    id: f.id,
    label: f.label,
    kind: f.kind ?? "text",
    options: f.options ?? [],
    placeholder: f.placeholder ?? "",
    section: f.section ?? "",
    ...(f.section ? { sectionId: sectionId(f.section) } : {}),
    wide: f.wide ?? true,
  }));
  const definition: WorksheetDefinition = parseWorksheet({
    title: spec.worksheet.title,
    description: spec.worksheet.description ?? "",
    ...(sectionTitles.length
      ? { sections: sectionTitles.map((title) => ({ id: sectionId(title), title })) }
      : {}),
    fields,
  });
  const fieldById = new Map(definition.fields.map((f) => [f.id, f]));
  const placedOn = new Map<string, string[]>();
  const notePlacement = (fieldId: string, slideTitle: string, path: string) => {
    if (!fieldById.has(fieldId)) {
      errors.push({
        code: "UNKNOWN_FIELD_REF",
        path,
        message: `未知のワークシート項目です: ${fieldId}`,
        actual: fieldId,
        aiHint: `Field "${fieldId}" is referenced but not defined in worksheet.fields.`,
      });
      return;
    }
    placedOn.set(fieldId, [...(placedOn.get(fieldId) ?? []), slideTitle]);
  };

  const images: BuildReport["images"] = [];
  const frames: LessonFrame[] = [];

  const responseElement = (field: WorksheetField, h: number): Element => ({
    id: nextId(),
    type: "shape",
    shape: "rounded",
    x: 0,
    y: 0,
    w: CONTENT_W,
    h,
    fill: "#ffffff",
    stroke: "#a7c0ab",
    strokeWidth: 1,
    text: field.label,
    fontSize: 20,
    color: INK,
    responseField: {
      source: "worksheet",
      deckId: fileDeckId,
      worksheetId,
      field,
      showLabel: true,
    },
  });
  const defaultFieldHeight = (f: WorksheetField) =>
    f.kind === "checkbox"
      ? 60
      : f.kind === "radar"
        ? 230
        : f.kind === "single" || f.kind === "multiple"
          ? 160
          : 150;

  const textEl = (
    text: string,
    opts: Partial<Element> & { x: number; y: number; w: number; h: number },
  ): Element => ({
    id: nextId(),
    type: "text",
    text,
    color: BODY,
    ...opts,
  });

  const lookupAsset = (name: string) =>
    assets.get(name) ??
    assets.get(name.split("/").pop() ?? name);

  const buildSlide = (slideSpec: LessonSpec["slides"][number]): Slide => {
    const elements: Element[] = [];
    let cursor = 30;
    const put = (el: Element, advance: number) => {
      elements.push(el);
      cursor += advance;
    };
    slideSpec.blocks.forEach((block, bi) => {
      const path = `slides[${slideIndex}].blocks[${bi}]`;
      switch (block.type) {
        case "title": {
          put(
            textEl(block.text, {
              x: MARGIN, y: cursor + 90, w: CONTENT_W, h: 90,
              fontSize: 42, bold: true, color: INK,
              textAlign: "center", verticalAlign: "middle",
            }),
            200,
          );
          if (block.sub)
            put(
              textEl(block.sub, {
                x: MARGIN, y: cursor, w: CONTENT_W, h: 60,
                fontSize: 24, textAlign: "center", verticalAlign: "middle",
              }),
              80,
            );
          break;
        }
        case "heading": {
          put(
            textEl(block.text, {
              x: MARGIN, y: cursor, w: CONTENT_W, h: 48,
              fontSize: 30, bold: true, color: INK, verticalAlign: "middle",
            }),
            62,
          );
          break;
        }
        case "body": {
          const h = block.h ?? block.lines.length * 40 + 16;
          const el = textEl(block.lines.join("\n"), {
            x: block.x ?? MARGIN, y: block.y ?? cursor,
            w: block.w ?? CONTENT_W, h,
            fontSize: block.fontSize ?? 22,
            bullets: block.bullets ?? false, verticalAlign: "top",
          });
          if (block.y === undefined) put(el, h + 14);
          else elements.push(el);
          break;
        }
        case "question": {
          const field = fieldById.get(block.field);
          if (!field) {
            notePlacement(block.field, slideSpec.title, `${path}.field`);
            break;
          }
          notePlacement(field.id, slideSpec.title, `${path}.field`);
          if (block.prompt)
            put(
              textEl(block.prompt, {
                x: MARGIN, y: cursor, w: CONTENT_W, h: 44,
                fontSize: 24, bold: true, color: INK, verticalAlign: "middle",
              }),
              56,
            );
          const h = block.h ?? defaultFieldHeight(field);
          const el = responseElement(field, h);
          el.x = block.x ?? MARGIN;
          el.y = block.y ?? cursor;
          el.w = block.w ?? CONTENT_W;
          if (block.y === undefined) put(el, h + 16);
          else elements.push(el);
          break;
        }
        case "checks": {
          if (block.heading)
            put(
              textEl(block.heading, {
                x: MARGIN, y: cursor, w: CONTENT_W, h: 40,
                fontSize: 22, bold: true, color: INK, verticalAlign: "middle",
              }),
              50,
            );
          const cols = block.cols ?? 1;
          const gap = 14;
          const boxW = Math.floor((CONTENT_W - gap * (cols - 1)) / cols);
          block.fields.forEach((id, i) => {
            const field = fieldById.get(id);
            if (!field) {
              notePlacement(id, slideSpec.title, `${path}.fields`);
              return;
            }
            if (field.kind !== "checkbox") {
              errors.push({
                code: "CHECKS_FIELD_KIND",
                path: `${path}.fields`,
                slide: `スライド${slideIndex + 1}「${slideSpec.title}」`,
                message: `checks には checkbox 項目だけ置けます: ${id}`,
                actual: `${id} (${field.kind})`,
                aiHint: `Checks blocks can only place checkbox fields; "${id}" is "${field.kind}". Change the field kind to checkbox or use a question block.`,
              });
              return;
            }
            notePlacement(id, slideSpec.title, `${path}.fields`);
            const el = responseElement(field, 54);
            el.w = boxW;
            el.x = MARGIN + (i % cols) * (boxW + gap);
            el.y = cursor + Math.floor(i / cols) * 62;
            elements.push(el);
          });
          cursor += Math.ceil(block.fields.length / cols) * 62 + 8;
          break;
        }
        case "chart": {
          const chart = parseChart({
            kind: block.kind ?? "bar",
            title: block.title,
            series: block.points.map((p, i) => ({
              id: deterministicUuid(`${seed}:cs:${slideIndex}:${i}`),
              label: p.label,
              value: p.value,
              color: p.color ?? chartColors[i % chartColors.length],
            })),
            showValues: block.showValues ?? true,
            showLegend: block.showLegend ?? false,
          });
          const el: Element = {
            id: nextId(),
            type: "chart",
            x: block.x ?? MARGIN, y: block.y ?? cursor,
            w: block.w ?? CONTENT_W, h: block.h ?? 300,
            chart,
          };
          if (block.y === undefined) put(el, el.h + 16);
          else elements.push(el);
          break;
        }
        case "image": {
          const name = block.src ?? block.path;
          const asset = name ? lookupAsset(name) : undefined;
          if (!asset) {
            if (name && options.missingImage === "error") {
              errors.push({
                code: "IMAGE_MISSING",
                path: `${path}.src`,
                slide: `スライド${slideIndex + 1}「${slideSpec.title}」`,
                message: `画像「${name}」が付属していません。`,
                actual: name,
                aiHint: `Image "${name}" is referenced but not included. Include the file or remove the src to make it a frame.`,
              });
              break;
            }
            // A frame: a placeholder shape the teacher fills in later.
            const w = block.w ?? 440;
            const h = block.h ?? 260;
            const el: Element = {
              id: nextId(),
              type: "shape",
              shape: "rounded",
              x: block.x ?? MARGIN + Math.round((CONTENT_W - w) / 2),
              y: block.y ?? cursor,
              w, h,
              fill: "#fff7e6",
              stroke: "#c98a2d",
              strokeWidth: 2,
              text: [
                "画像の枠（あとで画像を入れてください）",
                block.note ? `内容: ${block.note}` : "",
                block.source ? `出典: ${block.source}` : "",
                block.fileName ? `ファイル名の目安: ${block.fileName}` : "",
                name ? `ファイル名の目安: ${name.split("/").pop()}` : "",
              ]
                .filter(Boolean)
                .join("\n"),
              fontSize: 18,
              color: INK,
              textAlign: "center",
              verticalAlign: "middle",
            };
            frames.push({
              slideTitle: slideSpec.title,
              elementId: el.id,
              note: block.note,
              source: block.source,
              fileName: block.fileName ?? (name ? name.split("/").pop() : undefined),
            });
            if (block.y === undefined) put(el, h + 12);
            else elements.push(el);
            if (block.caption)
              put(
                textEl(block.caption, {
                  x: MARGIN, y: cursor, w: CONTENT_W, h: 30,
                  fontSize: 16, textAlign: "center",
                }),
                38,
              );
            break;
          }
          const buf = asset.bytes;
          const mime = imageMime(buf);
          if (!mime) {
            errors.push({
              code: "IMAGE_BAD_TYPE",
              path: `${path}.src`,
              slide: `スライド${slideIndex + 1}「${slideSpec.title}」`,
              message: `画像「${name}」の形式が対応していません（PNG／JPEG／WebP／GIFのみ）。`,
              actual: name,
              aiHint: `Image "${name}" is not PNG, JPEG, WebP or GIF data.`,
            });
            break;
          }
          if (buf.length > MAX_IMAGE_BYTES) {
            errors.push({
              code: "IMAGE_TOO_LARGE",
              path: `${path}.src`,
              slide: `スライド${slideIndex + 1}「${slideSpec.title}」`,
              message: `画像「${name}」が大きすぎます（1枚6MBまで）。`,
              actual: `${buf.length} bytes`,
              aiHint: `Image "${name}" is ${buf.length} bytes; the limit is ${MAX_IMAGE_BYTES} bytes per image.`,
            });
            break;
          }
          images.push({ path: name!, bytes: buf.length });
          if (buf.length > 1_500_000)
            warnings.push(
              `画像が大きいため、縮小を検討してください（${(buf.length / 1e6).toFixed(1)}MB）: ${name}`,
            );
          let w = block.w ?? 440;
          let h = block.h ?? 300;
          const size = imageSize(buf);
          if (size && !block.w && !block.h) {
            const scale = Math.min(w / size.w, 340 / size.h, 1);
            w = Math.round(size.w * scale);
            h = Math.round(size.h * scale);
          } else if (size && block.w && !block.h) {
            h = Math.round((block.w * size.h) / size.w);
          } else if (size && block.h && !block.w) {
            w = Math.round((block.h * size.w) / size.h);
          }
          const el: Element = {
            id: nextId(),
            type: "image",
            x: block.x ?? MARGIN + Math.round((CONTENT_W - w) / 2),
            y: block.y ?? cursor,
            w, h,
            src: `data:${mime};base64,${bytesToBase64(buf)}`,
            altText: block.caption ?? "",
          };
          if (block.y === undefined) put(el, h + 12);
          else elements.push(el);
          if (block.caption)
            put(
              textEl(block.caption, {
                x: MARGIN, y: cursor, w: CONTENT_W, h: 30,
                fontSize: 16, textAlign: "center",
              }),
              38,
            );
          break;
        }
        case "boxes": {
          if (block.heading)
            put(
              textEl(block.heading, {
                x: MARGIN, y: cursor, w: CONTENT_W, h: 40,
                fontSize: 22, bold: true, color: INK, verticalAlign: "middle",
              }),
              50,
            );
          const cols = block.cols ?? block.items.length;
          const rows = Math.ceil(block.items.length / cols);
          const gap = 14;
          const boxW = Math.floor((CONTENT_W - gap * (cols - 1)) / cols);
          const boxH = block.boxH ?? 92;
          block.items.forEach((item, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            elements.push({
              id: nextId(),
              type: "shape",
              shape: "rounded",
              x: MARGIN + col * (boxW + gap),
              y: cursor + row * (boxH + gap),
              w: boxW, h: boxH,
              fill: item.fill ?? BOX_FILLS[i % BOX_FILLS.length],
              stroke: "#b9c8bb",
              strokeWidth: 1,
              text: item.text,
              fontSize: 20, bold: true, color: INK,
              textAlign: "center", verticalAlign: "middle",
            });
          });
          cursor += rows * (boxH + gap) + 10;
          break;
        }
        case "worksheet": {
          elements.push({
            id: nextId(),
            type: "shape",
            shape: "rounded",
            x: 20, y: 15, w: 920, h: 510,
            fill: "#ffffff",
            stroke: "#dc8945",
            text: `ワークシート：${definition.title}`,
            fontSize: 20,
            color: INK,
            worksheet: { ...definition, deckId: fileDeckId, worksheetId },
          });
          for (const f of definition.fields)
            notePlacement(f.id, slideSpec.title, path);
          break;
        }
      }
    });
    if (cursor > H - 10 && elements.length > 1)
      warnings.push(
        `スライド「${slideSpec.title}」の内容が縦にあふれている可能性があります（~${cursor}px）`,
      );
    const slide: Slide = {
      id: deterministicUuid(`${seed}:s:${slideIndex}`),
      x: slideSpec.at[0],
      y: slideSpec.at[1],
      title: slideSpec.title,
      background: slideSpec.background ?? "#ffffff",
      ...(slideSpec.notes ? { speakerNotes: slideSpec.notes } : {}),
      elements,
    };
    slideIndex++;
    return slide;
  };

  const builtSlides = spec.slides.map(buildSlide);
  for (const slide of builtSlides)
    for (const el of slide.elements)
      if (el.x < 0 || el.y < 0 || el.x + el.w > W || el.y + el.h > H)
        errors.push({
          code: "ELEMENT_OUT_OF_BOUNDS",
          path: "",
          slide: `スライド「${slide.title}」`,
          message: `スライド「${slide.title}」の要素が画面（960x540）からはみ出しています: ${el.type} x=${el.x} y=${el.y} w=${el.w} h=${el.h}。画像や回答欄を小さくするか、ブロックを分けてください。`,
          actual: `${el.type} x=${el.x} y=${el.y} w=${el.w} h=${el.h}`,
          aiHint: `An element on slide "${slide.title}" exceeds the 960x540 canvas (${el.type} x=${el.x} y=${el.y} w=${el.w} h=${el.h}). Make it smaller or split the slide.`,
        });
  if (errors.length) throw new LessonSpecError(errors);
  const rawDeck = { version: 1 as const, title: spec.title, slides: builtSlides };
  const deck = parseDeck(serializeDeck(rawDeck as Deck));

  for (const f of definition.fields)
    if (!placedOn.has(f.id))
      warnings.push(
        `項目「${f.label}」(${f.id}) はどのスライドにも配置されていません（ワークシート全体ページにも未配置なら追加してください）`,
      );

  return {
    deck,
    report: {
      slides: spec.slides.map((s) => ({
        title: s.title,
        at: s.at,
        blocks: s.blocks.map((b) => b.type),
      })),
      fields: definition.fields.map((f) => ({
        id: f.id,
        label: f.label,
        placedOn: placedOn.get(f.id) ?? [],
      })),
      images,
      frames,
      warnings,
      seed,
      engineVersion: ENGINE_VERSION,
    },
  };
}
