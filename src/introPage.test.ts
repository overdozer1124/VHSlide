import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { environmentIntroPage, shouldShowIntro } from "./introPage";
import { introImages } from "./introContent";

const firstVisit = {
  enabled: true,
  signedIn: false,
  search: "",
  opened: false,
};
describe("shouldShowIntro", () => {
  it("shows the page on a first visit to the top page", () => {
    expect(shouldShowIntro(firstVisit)).toBe(true);
    expect(shouldShowIntro({ ...firstVisit, search: "?utm=x" })).toBe(true);
  });
  it.each([
    ["the environment turned it off", { enabled: false }],
    ["a session was restored", { signedIn: true }],
    ["this browser has opened the app before", { opened: true }],
    ["the link opens a room", { search: "?room=abc" }],
    ["the link is an invitation", { search: "?join=abc" }],
    ["the link is a join request", { search: "?request=abc" }],
    ["the link is a speaker window", { search: "?speaker=abc" }],
  ])("stays away when %s", (_reason, change) => {
    expect(shouldShowIntro({ ...firstVisit, ...change })).toBe(false);
  });
});
it("is on in every environment except INTRO_PAGE=off", () => {
  expect(environmentIntroPage(undefined)).toBe(true);
  expect(environmentIntroPage("")).toBe(true);
  expect(environmentIntroPage("on")).toBe(true);
  expect(environmentIntroPage("off")).toBe(false);
});
it("uses manual captures that exist", () => {
  for (const image of introImages)
    expect(existsSync(`public/${image.src}`), image.src).toBe(true);
});
