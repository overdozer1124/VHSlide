import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import { sample, serializeDeck } from "../../src/model";
import { saveJSON } from "../support/file-save";
import { changeScopeBook, scopeFixture } from "../support/scopeCloud";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=";

async function deckWithPhoto(page: Page, name: string) {
  const credential =
    process.env.VHSLIDE_TEST_BACKEND === "cloudflare"
      ? await (await page.request.get(`/__test/token?name=${name}`)).text()
      : name;
  const headers = { Origin: "http://127.0.0.1:3187" };
  expect(
    (
      await page.request.post("/api/auth/google", {
        headers,
        data: { credential },
      })
    ).status(),
  ).toBe(200);
  const { id } = await (
    await page.request.post("/api/decks", { headers, data: sample() })
  ).json();
  const source = sample();
  source.slides[0].title = "写真ページ";
  source.slides[0].elements.push({
    id: crypto.randomUUID(),
    type: "image",
    x: 20,
    y: 20,
    w: 100,
    h: 100,
    src: "data:image/png;base64," + PNG,
  });
  await page.goto(`/?room=${id}`);
  await expect(page.locator(".slide-card")).toHaveCount(5);
  await page
    .locator('input[type="file"]')
    .nth(2)
    .setInputFiles({
      name: "source.json",
      mimeType: "application/json",
      buffer: Buffer.from(serializeDeck(source)),
    });
  await expect(page.locator(".slide-card")).toHaveCount(10, {
    timeout: 30000,
  });
  return id;
}

async function downloadJSON(page: Page) {
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await saveJSON(page);
  const download = await downloadPromise;
  const path = await download.path();
  return JSON.parse(readFileSync(path!, "utf8")) as {
    slides: {
      title: string;
      elements: { type: string; src?: string }[];
    }[];
  };
}

test("JSON save embeds the deck photos as data URLs", async ({ page }) => {
  await deckWithPhoto(page, "json-save-host");
  const saved = await downloadJSON(page);
  await expect(page.locator(".toast")).toContainText(
    "JSONファイルを作成しました",
  );
  await expect(page.locator(".toast")).not.toContainText("元の参照のまま");
  const slide = saved.slides.find((s) => s.title === "写真ページ")!;
  const image = slide.elements.find((e) => e.type === "image")!;
  expect(image.src).toMatch(/^data:image\/png;base64,/);
});

test("JSON save completes even when a photo cannot be fetched", async ({
  page,
}) => {
  await deckWithPhoto(page, "json-save-blocked");
  await page.route("**/api/decks/*/assets/*", async (route) => {
    if (route.request().url().includes("download=1"))
      await route.fulfill({ status: 404, body: "gone" });
    else await route.continue();
  });
  const saved = await downloadJSON(page);
  await expect(page.locator(".toast")).toContainText("元の参照のまま");
  const slide = saved.slides.find((s) => s.title === "写真ページ")!;
  const image = slide.elements.find((e) => e.type === "image")!;
  expect(image.src).toContain("/api/decks/");
});

test("host exports only the chosen row as JSON from the row menu", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-row-export`);
  await page.locator('[data-page-id="p00"] .thumbnail').click();
  await expect(page.locator(".editor-workspace")).toBeVisible();
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page
    .getByRole("button", { name: "2段目の横のページをひらく" })
    .click({ button: "right" });
  await page
    .locator(".thumbnail-menu")
    .getByRole("menuitem", { name: "この段をJSONで出力" })
    .click();
  const download = await downloadPromise;
  const path = await download.path();
  const exported = JSON.parse(readFileSync(path!, "utf8")) as {
    slides: { id: string; title: string; x: number; y: number }[];
    sheets: { rowLabels?: Record<string, string> }[];
  };
  expect(exported.slides.map((s) => s.id).sort()).toEqual(["p01", "p11", "p21"]);
  expect(exported.slides.every((s) => s.y === 0)).toBe(true);
  expect(exported.slides.map((s) => s.x).sort()).toEqual([0, 1, 2]);
  expect(exported.sheets).toHaveLength(1);
  expect(exported.sheets[0].rowLabels).toEqual({ "0": "B班" });
});

test("host imports an exported row back, even after rows were reordered", async ({
  page,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-row-roundtrip`);
  // Row identities left behind by a reorder made the exported file fail
  // validation on the way back in (a lone remapped identity collides with
  // the default row identities when the file is parsed).
  await changeScopeBook(page, id, (book) => ({
    ...book,
    sheets: book.sheets!.map((s) => ({
      ...s,
      rowIds: { "0": "1", "1": "2", "2": "0" },
    })),
  }));
  await page.reload();
  await page.locator('[data-page-id="p00"] .thumbnail').click();
  await expect(page.locator(".editor-workspace")).toBeVisible();
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page
    .getByRole("button", { name: "2段目の横のページをひらく" })
    .click({ button: "right" });
  await page
    .locator(".thumbnail-menu")
    .getByRole("menuitem", { name: "この段をJSONで出力" })
    .click();
  const download = await downloadPromise;
  const buffer = readFileSync((await download.path())!);
  await page.getByRole("button", { name: "全体マップへ", exact: true }).click();
  await expect(page.locator(".slide-card")).toHaveCount(9);
  await page
    .locator('input[type="file"][accept=".json,application/json"]')
    .setInputFiles({ name: "row.json", mimeType: "application/json", buffer });
  await expect(page.locator(".toast")).toContainText(
    "JSONの3ページを現在のシートの下に追加しました",
    { timeout: 30000 },
  );
  await expect(page.locator(".slide-card")).toHaveCount(12);
});
