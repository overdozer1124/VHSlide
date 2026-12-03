import { test, expect } from "@playwright/test";
import type { Page, CDPSession } from "@playwright/test";
import type { Deck } from "../../src/model";

// Trial #6 (page editor) regression coverage:
// K1 edit-time drag handle, K3 free rotation, K7 canvas zoom, K9 swipe
// suppression while a real drag is in progress.
const fixture: Deck = {
  version: 1,
  title: "試行6の確認",
  slides: Array.from({ length: 3 }, (_, x) => ({
    id: `page-${x}-0`,
    x,
    y: 0,
    title: `1.${x + 1}`,
    background: "#ffffff",
    elements: [
      {
        id: `shape-${x}`,
        type: "shape",
        shape: "rect",
        x: 340,
        y: 200,
        w: 280,
        h: 140,
        fill: "#e5f0dc",
        stroke: "#173d38",
      },
      {
        id: `text-${x}`,
        type: "text",
        x: 60,
        y: 40,
        w: 300,
        h: 90,
        text: "ここで文字を編集",
        fontSize: 24,
        color: "#173d38",
      },
      {
        id: `vtext-${x}`,
        type: "text",
        x: 60,
        y: 300,
        w: 120,
        h: 200,
        text: "たて書き",
        fontSize: 24,
        color: "#173d38",
        writingMode: "vertical-rl",
      },
    ],
  })),
} as Deck;

const title = (page: Page) =>
  page.getByRole("textbox", { name: "ページの名前", exact: true });
const pager = (page: Page) => page.locator(".editor-pager");
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("vhslide-deck-v1")!));
const savedRotation = async (page: Page, id = "shape-0") =>
  (await saved(page)).slides[0].elements.find((e: any) => e.id === id)
    ?.rotation ?? 0;

async function open(page: Page) {
  await page.addInitScript(
    (deck) => localStorage.setItem("vhslide-deck-v1", JSON.stringify(deck)),
    fixture,
  );
  await page.goto("/");
  await page.getByRole("button", { name: "1.1を編集", exact: true }).click();
  await expect(pager(page)).toHaveAttribute("data-pan-phase", "idle");
  return page.context().newCDPSession(page);
}

test("K1: the drag handle on the editing frame moves the text box mid-edit", async ({
  page,
}) => {
  await open(page);
  const text = page.locator('.editor-page-current .element[data-element-id="text-0"]');
  await text.click();
  const handle = page.locator(".editor-page-current .edit-drag-handle");
  await expect(handle).toBeVisible();
  expect(await handle.evaluate((n) => n.className)).not.toContain("vertical");
  const before = (await text.boundingBox())!;
  const hb = (await handle.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 70, hb.y + hb.height / 2 + 50, {
    steps: 8,
  });
  await page.mouse.up();
  // Grabbing the handle leaves text editing and moves the box.
  await expect(handle).toHaveCount(0);
  const after = (await text.boundingBox())!;
  expect(after.x - before.x).toBeGreaterThan(50);
  expect(after.y - before.y).toBeGreaterThan(30);
});

test("K1: a vertical text box carries its handle on the top-right", async ({
  page,
}) => {
  await open(page);
  await page.locator('.editor-page-current .element[data-element-id="vtext-0"]').click();
  const handle = page.locator(".editor-page-current .edit-drag-handle");
  await expect(handle).toBeVisible();
  expect(await handle.evaluate((n) => n.className)).toContain("vertical");
});

test("K3: the rotate handle turns an element freely and the angle field sets degrees", async ({
  page,
}) => {
  await open(page);
  const shape = page.locator('.editor-page-current .element[data-element-id="shape-0"]');
  await shape.click();
  const handle = page.locator(".editor-page-current .rotate-handle");
  await expect(handle).toBeVisible();
  const box = (await shape.boundingBox())!,
    hb = (await handle.boundingBox())!;
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2,
    hx = hb.x + hb.width / 2,
    hy = hb.y + hb.height / 2,
    r = Math.hypot(hx - cx, hy - cy),
    start = Math.atan2(hy - cy, hx - cx);
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    const a = start + ((Math.PI / 4) * step) / 10;
    await page.mouse.move(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  await page.mouse.up();
  await expect.poll(() => savedRotation(page)).toBeGreaterThan(38);
  expect(await savedRotation(page)).toBeLessThan(52);
  // The numeric angle field in 配置 > サイズ・向き sets an exact degree.
  await page.getByRole("tab", { name: "配置", exact: true }).click();
  await page.getByText("サイズ・向き", { exact: true }).click();
  const angle = page.getByLabel("回転（度）", { exact: true });
  await angle.fill("30");
  await angle.press("Enter");
  await angle.blur();
  await expect.poll(() => savedRotation(page)).toBe(30);
});

test("K7: zoom buttons magnify the canvas and 全体に戻る restores the fit", async ({
  page,
}) => {
  await open(page);
  const width = async () => (await pager(page).boundingBox())!.width;
  const fitted = await width();
  await expect(page.locator(".canvas-zoom-value")).toHaveText("100%");
  await expect(
    page.getByRole("button", { name: "全体に戻る", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "拡大", exact: true }).click();
  await expect(page.locator(".canvas-zoom-value")).toHaveText("125%");
  await expect.poll(width).toBeCloseTo(fitted * 1.25, 0);
  await page.getByRole("button", { name: "全体に戻る", exact: true }).click();
  await expect(page.locator(".canvas-zoom-value")).toHaveText("100%");
  await expect.poll(width).toBeCloseTo(fitted, 0);
});

test("K9: a touch drag on the rotate handle rotates instead of turning the page", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "touch", "実タッチの操作");
  const cdp = await open(page);
  await page.locator('.editor-page-current .element[data-element-id="shape-0"]').tap();
  const handle = page.locator(".editor-page-current .rotate-handle");
  await expect(handle).toBeVisible();
  const shape = page.locator('.editor-page-current .element[data-element-id="shape-0"]');
  const box = (await shape.boundingBox())!,
    hb = (await handle.boundingBox())!;
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2,
    hx = hb.x + hb.width / 2,
    hy = hb.y + hb.height / 2,
    r = Math.hypot(hx - cx, hy - cy),
    start = Math.atan2(hy - cy, hx - cx);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id: 1, x: hx, y: hy }],
  });
  for (let step = 1; step <= 8; step++) {
    const a = start + ((Math.PI / 4) * step) / 8;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { id: 1, x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) },
      ],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(title(page)).toHaveValue("1.1");
  await expect.poll(() => savedRotation(page)).toBeGreaterThan(30);
});
