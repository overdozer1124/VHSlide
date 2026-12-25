import type { EmbedOutputDecl } from "./embedBinding.ts";
import { TEXT_PLACEHOLDER_DEFAULT } from "./worksheets.ts";
import type { WorksheetField, WorksheetView } from "./worksheets.ts";

/**
 * アプリの出力1つに対して、その出力専用の回答欄を新しく作るための欄データ。
 * 保存先は既存の欄から選ばせず、必ず新規の欄にする（ODN 指示 2026-12-04：
 * 既存の欄へ結びつけると設問の回答と混ざり、分かりにくい）。
 * 選択肢・レーダーの項目は、アプリが宣言で知らせてきたものを使い、
 * 無ければ仮のものが入る（先生がワークシート側で直せる）。
 */
export function fieldForEmbedOutput(
  decl: EmbedOutputDecl,
  sheet: Pick<WorksheetView, "sections">,
): WorksheetField {
  const kind: WorksheetField["kind"] =
    decl.type === "text"
      ? "text"
      : decl.type === "image"
        ? "free"
        : decl.type === "choice"
          ? "single"
          : decl.type === "choices"
            ? "multiple"
            : decl.type === "check"
              ? "checkbox"
              : decl.type === "order"
                ? "order"
                : "radar";
  const lastSection = sheet.sections?.at(-1);
  const field: WorksheetField = {
    id: crypto.randomUUID(),
    label: decl.label,
    kind,
    options:
      kind === "single" || kind === "multiple" || kind === "order"
        ? (decl.options ?? ["選択肢1", "選択肢2"])
        : [],
    placeholder: kind === "text" ? TEXT_PLACEHOLDER_DEFAULT : "",
    section: lastSection?.title ?? "",
    wide: kind === "text" || kind === "free",
  };
  if (lastSection) field.sectionId = lastSection.id;
  if (kind === "radar") {
    field.radar = {
      axes: decl.axes ?? ["項目1", "項目2", "項目3"],
      series: decl.series ?? ["値"],
      min: decl.min ?? 0,
      max: decl.max ?? 5,
    };
  }
  return field;
}

/** 宣言に選択肢・項目が無く、仮のものが入る出力かどうか（案内文の出し分け）。 */
export function embedDeclNeedsSetup(decl: EmbedOutputDecl): boolean {
  if (decl.type === "choice" || decl.type === "choices" || decl.type === "order")
    return !decl.options;
  if (decl.type === "numbers") return !decl.axes;
  return false;
}
