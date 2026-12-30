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

test("the inspector switches panes and the sidebar toggle stays on top", async ({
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
    {
      id: "plain-1",
      type: "shape",
      shape: "rounded",
      x: 500,
      y: 10,
      w: 200,
      h: 120,
      fill: "#ffffff",
      stroke: "#587d59",
      color: "#173d38",
      fontSize: 20,
      text: "図形",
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

  // A page without a selection has nothing to switch between.
  const switcher = page.getByRole("tablist", { name: "設定の切り替え" });
  await expect(switcher).toHaveCount(0);

  // Selecting the embed element brings the switch, starting on its own
  // editor. Only one pane is shown at a time.
  const embed = page.locator(
    '.editor-page-current .element[data-element-id="embed-1"]',
  );
  const plain = page.locator(
    '.editor-page-current .element[data-element-id="plain-1"]',
  );
  await embed.click();
  const embedTab = switcher.getByRole("tab", {
    name: "埋め込みの設定",
    exact: true,
  });
  const elementTab = switcher.getByRole("tab", {
    name: "要素の設定",
    exact: true,
  });
  await expect(switcher.getByRole("tab")).toHaveCount(2);
  await expect(embedTab).toHaveAttribute("aria-selected", "true");
  const urlField = page.getByLabel("アプリのURL", { exact: true });
  const heading = page.locator(".editor-inspector-heading");
  await expect(urlField).toBeVisible();
  await expect(heading).toBeHidden();
  // The old folding toggle is gone.
  await expect(inspector.locator(".inspector-section-toggle")).toHaveCount(0);

  // An unsaved edit survives switching away and back.
  await urlField.fill("https://example.com/draft");
  await elementTab.click();
  await expect(elementTab).toHaveAttribute("aria-selected", "true");
  await expect(urlField).toBeHidden();
  await expect(heading).toBeVisible();
  const headingBox = (await heading.boundingBox())!;
  expect(headingBox.y - asideBox.y).toBeLessThan(220);
  // The element settings keep their own folding toggle.
  await page.getByRole("button", { name: "設定項目をたたむ" }).click();
  await expect(page.locator(".inspector-scroll")).toBeHidden();
  await page.getByRole("button", { name: "設定項目を開く" }).click();
  await expect(page.locator(".inspector-scroll")).toBeVisible();

  // The choice holds while the same element stays selected, even when an
  // edit changes the element.
  await page.getByRole("tab", { name: "配置", exact: true }).click();
  const left = () => embed.evaluate((node) => node.getBoundingClientRect().x);
  const before = await left();
  await inspector.getByRole("button", { name: "右", exact: true }).click();
  await expect.poll(left).toBeGreaterThan(before + 20);
  await expect(elementTab).toHaveAttribute("aria-selected", "true");
  await expect(heading).toBeVisible();

  // Arrow keys switch as well.
  await elementTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(embedTab).toBeFocused();
  await expect(urlField).toBeVisible();
  await expect(urlField).toHaveValue("https://example.com/draft");
  await page.keyboard.press("ArrowRight");
  await expect(heading).toBeVisible();

  // An ordinary element has no switch; coming back starts on the
  // dedicated editor again.
  await plain.click();
  await expect(switcher).toHaveCount(0);
  await expect(heading).toBeVisible();
  await embed.click();
  await expect(embedTab).toHaveAttribute("aria-selected", "true");
  await expect(urlField).toBeVisible();
  await expect(heading).toBeHidden();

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
