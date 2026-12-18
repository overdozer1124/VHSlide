import { createContext, useCallback, useContext } from "react";
import type { DisplayMode } from "./displayMode";
import { studentText } from "./studentText";
import type { StudentTextKey, TextVars } from "./studentText";

/** The wording mode of the students' screens, handed down from App. Parts
 * never branch on the mode themselves: they look their wording up with
 * `useStudentText()`. Outside a provider the normal wording is shown. */
export const DisplayModeContext = createContext<DisplayMode>("normal");

export function useDisplayMode(): DisplayMode {
  return useContext(DisplayModeContext);
}

export type StudentTextFn = (key: StudentTextKey, vars?: TextVars) => string;

export function useStudentText(): StudentTextFn {
  const mode = useContext(DisplayModeContext);
  return useCallback(
    (key: StudentTextKey, vars?: TextVars) => studentText(mode, key, vars),
    [mode],
  );
}
