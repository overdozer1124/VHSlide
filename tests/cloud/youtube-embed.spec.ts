import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { blank } from "../../src/model";
const headers = { Origin: "http://127.0.0.1:3187" };
async function signIn(page: Page, name: string) {
  const credential =
    process.env.VHSLIDE_TEST_BACKEND === "cloudflare"
      ? await (await page.request.get(`/__test/token?name=${name}`)).text()
      : name;
  expect(
    (
      await page.request.post("/api/auth/google", {
        headers,
        data: { credential },
      })
    ).status(),
  ).toBe(200);
}

// The real YouTube is replaced by a stand-in player page served for the
// embed URL, so the test verifies the conversion (share link -> embed
// URL) and the frame attributes without depending on YouTube itself.
test("a youtu.be share link is shown through the YouTube embed URL", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "ythost");
  await page.route("https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><html><body><h1>FAKE PLAYER</h1></body></html>",
    });
  });
  const slide = {
    ...blank(0, 0),
    title: "動画のページ",
    elements: [
      {
        id: "embedel",
        type: "shape",
        shape: "rect",
        x: 40,
        y: 40,
        w: 880,
        h: 460,
        fill: "#ffffff",
        stroke: "#173d38",
        embed: { url: "https://youtu.be/RnaRqQIMjf4?si=tmKrAzSizU8ZfSjS" },
      },
    ],
  };
  const created = await page.request.post("/api/decks", {
    headers,
    data: { version: 1, title: "YouTube埋め込み検証", slides: [slide] },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  await page.goto(`/?room=${id}`);
  await page
    .getByRole("button", { name: "発表する", exact: true })
    .click();
  const frame = page.locator(".present-mode .slide-embed iframe");
  await expect(frame).toHaveAttribute(
    "src",
    "https://www.youtube.com/embed/RnaRqQIMjf4?enablejsapi=1",
  );
  await expect(frame).toHaveAttribute(
    "referrerpolicy",
    "strict-origin-when-cross-origin",
  );
  const player = page.frameLocator(".present-mode .slide-embed iframe");
  await expect(player.locator("h1")).toHaveText("FAKE PLAYER");
});
