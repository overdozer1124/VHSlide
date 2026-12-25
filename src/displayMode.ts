/** Wording mode of the students' screens (0.207.0). "normal" is the
 * wording used so far; "easy" is the wording for younger pupils. The
 * program is the same everywhere: an environment only chooses its default
 * (DEFAULT_DISPLAY_MODE), and a host can override it per work. */
export type DisplayMode = "normal" | "easy";
export const DISPLAY_MODES: readonly DisplayMode[] = ["normal", "easy"];
export function parseDisplayMode(value: unknown): DisplayMode | undefined {
  return value === "normal" || value === "easy" ? value : undefined;
}
/** Environment default: anything but a valid mode falls back to "normal". */
export function environmentDisplayMode(value: unknown): DisplayMode {
  return (
    parseDisplayMode(typeof value === "string" ? value.trim() : value) ??
    "normal"
  );
}
/** The mode a viewer's student-facing wording follows. Inside a work,
 * guests follow the work's mode (else the environment default); hosts keep
 * the normal wording unless the work opts in with teacherFollowsEasy
 * (0.210.0), in which case they see the students' mode. Outside a work
 * (work list, join flow) the environment default applies. */
export function effectiveDisplayMode(options: {
  inWork: boolean;
  host: boolean;
  workMode?: DisplayMode;
  environment: DisplayMode;
  teacherFollowsEasy?: boolean;
}): DisplayMode {
  if (!options.inWork) return options.environment;
  const studentMode = options.workMode ?? options.environment;
  if (options.host) return options.teacherFollowsEasy ? studentMode : "normal";
  return studentMode;
}
