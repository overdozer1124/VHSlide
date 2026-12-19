import type { DisplayMode } from "./displayMode.ts";
import { studentText } from "./studentText.ts";
import type { StudentTextKey, TextVars } from "./studentText.ts";
export type CloudSaveSnapshot = {
  document: "saved" | "saving" | "reconnecting" | "stopped" | "recovery";
  notesSaving: number;
  notesFailed: number;
  notesDirty: number;
};
/** Header save state. `mode` words it for the viewer (0.208.0, the
 * students' easy display mode); the normal wording is unchanged. */
export function describeSaveState(
  s: CloudSaveSnapshot,
  mode: DisplayMode = "normal",
) {
  const t = (key: StudentTextKey, vars?: TextVars) =>
    studentText(mode, key, vars);
  const notes = s.notesFailed
    ? t("save.notesRetry", { n: s.notesFailed })
    : s.notesSaving || s.notesDirty
      ? t("save.notesSaving")
      : "";
  const base = t(
    (
      {
        saved: "save.cloudSaved",
        saving: "save.cloudSaving",
        reconnecting: "save.reconnecting",
        stopped: "save.stopped",
        recovery: "save.recovery",
      } as const
    )[s.document],
  );
  return {
    label:
      s.document === "saved" && notes
        ? t("save.bodySaved", { notes })
        : notes
          ? `${base}・${notes}`
          : base,
    severity:
      s.document === "stopped" || s.document === "recovery" || s.notesFailed
        ? "error"
        : s.document !== "saved" || s.notesSaving || s.notesDirty
          ? "pending"
          : "saved",
    detail: t("save.detail"),
  };
}
