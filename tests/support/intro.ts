import { INTRO_OPENED_KEY } from "../../src/introPage";
/** Browser storage of someone who has already pressed 「アプリを開く」. */
export const introSeen = (...origins: string[]) => ({
  cookies: [],
  origins: origins.map((origin) => ({
    origin,
    localStorage: [{ name: INTRO_OPENED_KEY, value: "1" }],
  })),
});
