import { test, expect, type Page } from "@playwright/test";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";

const headers = { Origin: scopeOrigin };
const mapOn = (page: Page) =>
  page.locator("[data-webbing-map].is-interactive").first();

test("the host makes, adds and renames groups on screen; students can pick them", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const id = await scopeFixture(page, `${info.project.name}-groups-host`);
  const guest = `${info.project.name}-groups-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers,
        data: {
          recipients: [
            {
              email: `${guest}@example.test`,
              access: {
                mode: "all",
                comment: true,
                rows: [],
                columns: [],
                slides: [],
              },
            },
          ],
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.post(`/api/decks/${id}/webbing`, {
        headers,
        data: { title: "班で考えよう", grouped: true },
      })
    ).status(),
  ).toBe(200);
  const writes: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() === "POST" && path.includes(`/decks/${id}/groups`))
      writes.push(path);
  });

  // Follow the same names the notice on the slide gives.
  const openGroups = async () => {
    await page.getByRole("button", { name: "フォーム", exact: true }).click();
    const panel = page.locator(".activity-panel");
    await panel.getByRole("tab", { name: "思考ツール" }).click();
    const section = panel.getByRole("region", {
      name: "ウェブマップ（これまでの分）",
    });
    await expect(section).toBeVisible();
    return section;
  };
  await page.goto(`/?room=${id}`);
  let section = await openGroups();
  await section.getByRole("button", { name: "受付を開始" }).click();
  await section
    .getByRole("button", { name: "このマップをスライドに配置" })
    .click();
  await expect(mapOn(page)).toBeVisible({ timeout: 15_000 });
  const notice = page.getByText("グループがまだ設定されていません。").first();
  await expect(notice).toContainText("「思考ツール」タブ");
  await expect(notice).toContainText("「ウェブマップ（これまでの分）」");
  await expect(notice).toContainText("「グループ（班）」");
  await page.screenshot({ path: info.outputPath("notice.png") });

  // Create: a repeated name is explained without asking the server.
  section = await openGroups();
  const box = section.getByRole("group", { name: "グループ（班）の設定" });
  const names = box.getByLabel(/グループの名前/);
  await names.fill("1班\n\n2班\n1班");
  await box.getByRole("button", { name: "グループを作る" }).click();
  await expect(box.getByRole("alert")).toContainText("「1班」が重複");
  await box.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("create.png") });
  expect(writes).toEqual([]);
  await names.fill("1班\n\n 2班 \n");
  await box.getByRole("button", { name: "グループを作る" }).click();
  const items = box.getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("1班（0人）");
  await expect(items.nth(1)).toContainText("2班（0人）");
  await expect(box.getByRole("alert")).toHaveCount(0);

  // Add, with the reason shown for a repeated name.
  const add = box.getByLabel("グループを追加");
  await add.fill("2班");
  await box.getByRole("button", { name: "足す" }).click();
  await expect(box.getByRole("alert")).toContainText("「2班」が重複");
  await add.fill("3班");
  await box.getByRole("button", { name: "足す" }).click();
  await expect(items).toHaveCount(3);
  await expect(add).toHaveValue("");

  // Rename in place, again refusing a repeated name.
  await box.getByRole("button", { name: "「3班」の名前を変更" }).click();
  const rename = box.getByLabel("「3班」の新しい名前");
  await rename.fill("1班");
  await box.getByRole("button", { name: "保存" }).click();
  await expect(items.nth(2).getByRole("alert")).toContainText("「1班」が重複");
  await rename.fill("ひまわり班");
  await box.getByRole("button", { name: "保存" }).click();
  await expect(items.nth(2)).toContainText("ひまわり班（0人）");
  await box.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("list.png") });
  expect(writes).toHaveLength(3);

  // The student is offered exactly these groups and joins one.
  const context = await browser.newContext({
    ...info.project.use,
    baseURL: scopeOrigin,
  });
  try {
    const student = await context.newPage();
    await scopeLogin(student, guest);
    await student.goto(`/?room=${id}`);
    await student.locator(".slide-card").first().click();
    const map = mapOn(student);
    await expect(map).toBeVisible({ timeout: 15_000 });
    await expect(map.getByRole("button", { name: /に参加/ })).toHaveText([
      "1班に参加",
      "2班に参加",
      "ひまわり班に参加",
    ]);
    await map.getByRole("button", { name: "ひまわり班に参加" }).click();
    await expect(
      map.getByRole("tab", { name: /ひまわり班/ }),
    ).toBeVisible();
    await expect(items.nth(2)).toContainText("ひまわり班（1人）", {
      timeout: 40_000,
    });
  } finally {
    await context.close();
  }
});
