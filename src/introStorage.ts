import { INTRO_OPENED_KEY } from "./introPage";

/** Storage can be blocked; the page then simply appears on each visit. */
export function introOpened(): boolean {
  try {
    return localStorage.getItem(INTRO_OPENED_KEY) !== null;
  } catch {
    return false;
  }
}
export function rememberIntroOpened() {
  try {
    localStorage.setItem(INTRO_OPENED_KEY, "1");
  } catch {
    /* Opening the app must work without storage. */
  }
}
