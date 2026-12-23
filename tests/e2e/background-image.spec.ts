import { test, expect } from "@playwright/test";

// A 2×2 PNG (opaque red) is enough to prove the layer draws the chosen file.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("vhslide-deck-v1")) return;
    localStorage.setItem(
      "vhslide-deck-v1",
      JSON.stringify({
        version: 1,
        title: "背景画像の検証",
        slides: [
          {
            id: "p0",
            x: 0,
            y: 0,
            title: "はじめ",
            background: "#e5f0dc",
            elements: [],
          },
        ],
      }),
    );
  });
  await page.goto("/");
  await page.locator(".thumbnail").first().click();
  await expect(page.locator(".workspace-flight")).toHaveCount(0);
});

test("a background image set in the editor shows in the presentation", async ({
  page,
}) => {
  const panel = page.getByRole("region", { name: "背景の画像", exact: true });
  await expect(
    panel.getByRole("button", { name: "画像を選ぶ", exact: true }),
  ).toBeVisible();
  await panel.getByLabel("背景の画像ファイル", { exact: true }).setInputFiles({
    name: "pattern.png",
    mimeType: "image/png",
    buffer: png,
  });

  const editorLayer = page.locator(
    ".editor-workspace .slide-canvas .slide-background-image",
  );
  await expect(editorLayer).toHaveCount(1);
  // Defaults: fill the frame, fully opaque, over the unchanged colour.
  await expect(editorLayer).toHaveAttribute("data-layout", "cover");
  await expect(editorLayer).toHaveCSS("background-size", "cover");
  await expect(editorLayer).toHaveCSS("opacity", "1");
  await expect(editorLayer).toHaveCSS("pointer-events", "none");
  expect(
    await editorLayer.evaluate((e) => getComputedStyle(e).backgroundImage),
  ).toContain("data:image/png;base64,");
  await expect(page.locator(".editor-workspace .slide-canvas")).toHaveCSS(
    "background-color",
    "rgb(229, 240, 220)",
  );

  // Tile with a chosen size, and a lighter image.
  await panel.getByRole("button", { name: "並べる", exact: true }).click();
  await expect(editorLayer).toHaveAttribute("data-layout", "tile");
  await expect(editorLayer).toHaveCSS("background-size", "160px auto");
  const size = panel.getByRole("slider", { name: "並べる大きさ", exact: true });
  await size.fill("240");
  await expect(editorLayer).toHaveCSS("background-size", "240px auto");
  await panel
    .getByRole("slider", { name: "画像の濃さ", exact: true })
    .fill("40");
  await expect(editorLayer).toHaveCSS("opacity", "0.4");

  // The setting survives a reload (saved with the work).
  await page.reload();
  await page.getByRole("button", { name: "ページを編集", exact: true }).click();
  await expect(page.locator(".workspace-flight")).toHaveCount(0);
  await expect(editorLayer).toHaveAttribute("data-layout", "tile");
  await expect(editorLayer).toHaveCSS("opacity", "0.4");

  // Presentation draws the same layer.
  await page.getByRole("button", { name: "発表する", exact: true }).click();
  const presentLayer = page.locator(
    ".present-mode .present-slide:not(.present-slide-kept) .slide-background-image",
  );
  await expect(presentLayer).toHaveCount(1);
  await expect(presentLayer).toHaveAttribute("data-layout", "tile");
  await expect(presentLayer).toHaveCSS("background-size", "240px auto");
  await expect(presentLayer).toHaveCSS("opacity", "0.4");
  expect(
    await presentLayer.evaluate((e) => getComputedStyle(e).backgroundImage),
  ).toContain("data:image/png;base64,");
  await page.keyboard.press("Escape");
  await expect(page.locator(".present-mode")).toHaveCount(0);

  // Removing the image returns the slide to its colour only.
  await page
    .getByRole("region", { name: "背景の画像", exact: true })
    .getByRole("button", { name: "画像を外す", exact: true })
    .click();
  await expect(editorLayer).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "背景の画像", exact: true })
      .getByRole("button", { name: "画像を選ぶ", exact: true }),
  ).toBeVisible();
});
