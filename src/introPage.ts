/** The introduction page shown to first-time visitors (1.4.0). The program
 * is the same everywhere: an environment only turns it off (INTRO_PAGE=off). */

/** Set in localStorage once this browser has pressed 「アプリを開く」. */
export const INTRO_OPENED_KEY = "vhslide-intro-opened";

/** URL parameters that point at a work: a room, an invitation, a pending
 * join request (cloud.ts openLocation) and the speaker window (main.tsx). */
const DIRECT_LINK_PARAMS = ["room", "join", "request", "speaker"];

/** Server side: shown unless INTRO_PAGE is exactly "off". */
export function environmentIntroPage(value: string | undefined): boolean {
  return value?.trim() !== "off";
}

export function isDirectLink(search: string): boolean {
  const params = new URLSearchParams(search);
  return DIRECT_LINK_PARAMS.some((name) => params.has(name));
}

export function shouldShowIntro(options: {
  enabled: boolean;
  signedIn: boolean;
  search: string;
  opened: boolean;
}): boolean {
  return (
    options.enabled &&
    !options.signedIn &&
    !options.opened &&
    !isDirectLink(options.search)
  );
}
