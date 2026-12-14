import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { blank } from "../../src/model";
import type { Element } from "../../src/model";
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

test("the inspector sections collapse and the sidebar toggle stays on top", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "inspsectionshost");
  const slide = blank(0, 0);
  slide.elements = [
    {
      id: "embed-1",
      type: "shape",
      shape: "rounded",
      x: 10,
      y: 10,
      w: 400,
      h: 300,
      fill: "#ffffff",
      stroke: "#587d59",
      color: "#173d38",
      fontSize: 20,
      text: "アプリ：example.com",
      embed: { url: "https://example.com/app" },
    } as unknown as Element,
  ];
  const created = await page.request.post("/api/decks", {
    headers,
    data: {
      version: 1,
      title: "設定バーの項目分け検証",
      slides: [slide],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await page.goto(`/?room=${id}`);
  await expect(
    page.getByRole("textbox", { name: "作品のタイトル" }),
  ).toHaveValue("設定バーの項目分け検証");
  await page.locator('button.thumbnail[aria-current="page"]').click();
  const inspector = page.locator(".inspector");
  await expect(inspector).toBeVisible({ timeout: 10_000 });

  // The whole-sidebar toggle sits in a bar at the very top of the aside.
  const collapseAll = page.getByRole("button", {
    name: "右のサイドバーをたたむ",
  });
  await expect(collapseAll).toBeVisible();
  const asideBox = (await inspector.boundingBox())!;
  const toggleBox = (await collapseAll.boundingBox())!;
  expect(toggleBox.y - asideBox.y).toBeLessThan(48);

  // The inspector body folds from its own header.
  const bodyToggle = page.getByRole("button", { name: "設定項目をたたむ" });
  await expect(bodyToggle).toBeVisible();
  await bodyToggle.click();
  await expect(page.locator(".inspector-scroll")).toBeHidden();
  await page.getByRole("button", { name: "設定項目を開く" }).click();
  await expect(page.locator(".inspector-scroll")).toBeVisible();

  // Selecting the embed element brings the prelude section; folding it
  // brings the inspector header up near the top of the sidebar.
  await page
    .locator('.editor-page-current .element[data-element-id="embed-1"]')
    .click();
  const sectionToggle = page.getByRole("button", {
    name: "埋め込みアプリ",
  });
  await expect(sectionToggle).toBeVisible();
  const urlField = page.getByLabel("アプリのURL", { exact: true });
  await expect(urlField).toBeVisible();
  await sectionToggle.click();
  await expect(urlField).toBeHidden();
  await expect(sectionToggle).toBeVisible();
  const heading = page.locator(".editor-inspector-heading");
  await expect(heading).toBeVisible();
  const headingBox = (await heading.boundingBox())!;
  expect(headingBox.y - asideBox.y).toBeLessThan(220);
  await sectionToggle.click();
  await expect(urlField).toBeVisible();

  // The top bar still collapses the whole sidebar, and the collapsed
  // strip reopens it.
  await collapseAll.click();
  await expect(
    page.getByRole("button", { name: "右のサイドバーを表示" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "右のサイドバーを表示" }).click();
  await expect(inspector).toBeVisible();
  await expect(
    page.getByRole("button", { name: "右のサイドバーをたたむ" }),
  ).toBeVisible();
});
