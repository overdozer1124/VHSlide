import { test, expect } from "@playwright/test";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blank } from "../../src/model";

// Saving embedded apps' results into worksheet answers (docs/embed-apps.md),
// end to end, with the two public sample apps and the first real app
// (the 献立 calculator). The VHSlide side knows nothing about any of them:
// each app declares its outputs, the teacher adds a dedicated field
// for each in the sidebar.

const origin = "http://127.0.0.1:3187";
const headers = { Origin: origin };
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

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

type Field = Record<string, unknown> & { id: string; label: string };
const field = (patch: Field) => ({
  kind: "text",
  options: [],
  placeholder: "",
  section: "",
  wide: false,
  ...patch,
});

/** A host's work with one student, and an open worksheet with `fields`. */
async function setup(
  browser: Browser,
  page: Page,
  info: TestInfo,
  prefix: string,
  fields: ReturnType<typeof field>[],
) {
  const context = await browser.newContext(info.project.use);
  const student = await context.newPage();
  await signIn(page, `${prefix}-host`);
  await signIn(student, `${prefix}-student`);
  const created = await page.request.post("/api/decks", {
    headers,
    data: { version: 1, title: "アプリの結果", slides: [blank(0, 0)] },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const invite = await page.request.post(`/api/decks/${id}/invite`, {
    headers,
  });
  const token = new URL((await invite.json()).url).searchParams.get("join");
  const join = await (
    await student.request.post(`/api/invites/${token}/accept`, { headers })
  ).json();
  if (join.requestId)
    expect(
      (
        await page.request.post(`/api/decks/${id}/join-requests/approve`, {
          headers,
          data: { requestIds: [join.requestId] },
        })
      ).status(),
    ).toBe(200);
  const sheetResponse = await page.request.post(`/api/decks/${id}/worksheets`, {
    headers,
    data: { title: "アプリの記録", description: "", fields },
  });
  expect(sheetResponse.status()).toBe(200);
  const sheet = (await sheetResponse.json()).worksheets.find(
    (s: { title: string }) => s.title === "アプリの記録",
  );
  expect(
    (
      await page.request.post(
        `/api/decks/${id}/worksheets/${sheet.id}/status`,
        {
          headers,
          data: { status: "open" },
        },
      )
    ).status(),
  ).toBe(200);
  return { id, sheetId: sheet.id as string, student, context };
}

async function savedEmbed(page: Page, id: string) {
  const deck = (
    await (await page.request.get(`/api/decks/${id}/backup`)).json()
  ).deck;
  return deck.slides[0].elements.find((e: { embed?: unknown }) => e.embed)
    ?.embed as
    | {
        url: string;
        outputs?: { key: string; fieldId: string }[];
        declared?: { key: string }[];
      }
    | undefined;
}

async function ownValues(page: Page, id: string, sheetId: string) {
  const data = await (
    await page.request.get(`/api/decks/${id}/worksheets`)
  ).json();
  return (data.worksheets.find((s: { id: string }) => s.id === sheetId)?.own
    ?.values ?? {}) as Record<string, unknown>;
}

/** Host: open the app tab of the form panel and place a listed app. */
async function placeListedApp(page: Page, id: string, name: string) {
  await page.goto(`/?room=${id}`);
  await page.getByRole("button", { name: "フォーム", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "ワークシート",
    exact: true,
  });
  await dialog.getByRole("tab", { name: "アプリ" }).click();
  const appDialog = page.getByRole("dialog", { name: "アプリ", exact: true });
  await appDialog
    .locator(".embed-card", { hasText: name })
    .getByRole("button", { name: "配置", exact: true })
    .click();
  await expect(page.locator(".activity-panel")).toBeHidden();
  await expect(page.locator(".embed-sidebar-editor")).toBeVisible();
}

async function upload(page: Page, name: string, html: string) {
  const response = await page.request.post("/api/user-apps", {
    headers,
    data: { kind: "upload", name, html },
  });
  expect(response.status()).toBe(201);
}

/** The worksheet's current fields, as the host sees them. */
async function sheetFields(page: Page, id: string, sheetId: string) {
  const data = await (
    await page.request.get(`/api/decks/${id}/worksheets`)
  ).json();
  return (data.worksheets.find((s: { id: string }) => s.id === sheetId)
    ?.fields ?? []) as {
    id: string;
    label: string;
    kind: string;
    options?: string[];
    radar?: unknown;
  }[];
}

/** Add a dedicated new field for each declared output via the sidebar. */
async function createLinks(page: Page, titles: string[]) {
  const sidebar = page.locator(".embed-sidebar-editor");
  for (const title of titles) {
    const row = sidebar.locator(".embed-output-row", { hasText: title });
    const button = row.getByRole("button", {
      name: "回答欄を追加して結びつける",
    });
    await expect(button).toBeVisible({ timeout: 20_000 });
    await button.click();
    await expect(row.getByText("保存先：")).toBeVisible({ timeout: 20_000 });
  }
}

async function openAsStudent(student: Page, id: string) {
  await student.goto(`/?room=${id}`);
  const frame = student.locator(".slide-embed iframe").first();
  // The map may still be settling right after load: retry the open.
  await expect(async () => {
    await student.locator(".slide-card").first().click();
    await expect(frame).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  return student.frameLocator(".slide-embed iframe").first();
}

test("sample B (uploaded quiz): choice, choices, order, numbers and check reach the linked fields, come back on reopen, and the host never saves", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const { id, sheetId, student, context } = await setup(
    browser,
    page,
    info,
    "quiz",
    [field({ id: "memo", label: "メモ", kind: "text" })],
  );
  try {
    await upload(
      page,
      "見本B",
      read("docs/embed-samples/sample-quiz-rating.html"),
    );
    await placeListedApp(page, id, "見本B");

    // The app declares itself: the declaration is kept with the element,
    // and each output can add its own dedicated field.
    await expect
      .poll(async () => (await savedEmbed(page, id))?.declared?.length ?? 0, {
        timeout: 30_000,
      })
      .toBe(5);
    await createLinks(page, [
      "好きな季節（選択肢（1つ））",
      "好きな果物（選択肢（複数））",
      "学習の順番（並べ替え）",
      "自己評価（数値）",
      "できた（チェック）",
    ]);
    // Each output got its own new field, shaped by the declaration.
    const fields = await sheetFields(page, id, sheetId);
    const byLabel = new Map(fields.map((f) => [f.label, f]));
    expect(byLabel.get("好きな季節")).toMatchObject({
      kind: "single",
      options: ["春", "夏", "秋", "冬"],
    });
    expect(byLabel.get("好きな果物")).toMatchObject({
      kind: "multiple",
      options: ["りんご", "みかん", "ぶどう"],
    });
    expect(byLabel.get("学習の順番")).toMatchObject({
      kind: "order",
      options: ["調べる", "まとめる", "発表する"],
    });
    expect(byLabel.get("自己評価")).toMatchObject({
      kind: "radar",
      radar: {
        axes: ["集中", "協力", "工夫"],
        series: ["自分"],
        min: 1,
        max: 5,
      },
    });
    expect(byLabel.get("できた")).toMatchObject({ kind: "checkbox" });
    const fav = byLabel.get("好きな季節")!.id;
    const fruit = byLabel.get("好きな果物")!.id;
    const steps = byLabel.get("学習の順番")!.id;
    const rate = byLabel.get("自己評価")!.id;
    const done = byLabel.get("できた")!.id;
    await expect
      .poll(async () => (await savedEmbed(page, id))?.outputs?.length ?? 0)
      .toBe(5);

    // The host operating the app in the editor saves nothing.
    const hostFrame = page.frameLocator(".slide-embed iframe").first();
    await page.getByRole("button", { name: "アプリを操作する" }).click();
    await hostFrame.getByLabel("冬").check();
    await page.waitForTimeout(2500);
    expect(await ownValues(page, id, sheetId)).toEqual({});
    await page.getByRole("button", { name: /操作を終わる/ }).click();

    // The student only operates the app; the linked fields fill in.
    const app = await openAsStudent(student, id);
    await expect(app.locator("#status")).toContainText("自動で保存", {
      timeout: 20_000,
    });
    await app.getByLabel("夏").check();
    await app.getByLabel("みかん").check();
    await app.getByLabel("ぶどう").check();
    await app.getByRole("button", { name: "発表するを上へ" }).click();
    await app.getByLabel("集中").selectOption("4");
    await app.getByLabel("協力").selectOption("2");
    await app.getByLabel("工夫").selectOption("5");
    await app.getByLabel("できた").check();
    await expect(student.locator(".slide-embed-saved")).toBeVisible({
      timeout: 15_000,
    });
    await expect
      .poll(async () => await ownValues(student, id, sheetId), {
        timeout: 30_000,
      })
      .toMatchObject({
        [fav]: [1],
        [fruit]: [1, 2],
        [steps]: [0, 2, 1],
        [rate]: [4, 2, 5],
        [done]: true,
      });
    // An unlinked text field stays untouched.
    expect((await ownValues(student, id, sheetId)).memo).toBe("");

    // They are ordinary answers: the host's results and counts include them.
    const hostView = (
      await (await page.request.get(`/api/decks/${id}/worksheets`)).json()
    ).worksheets.find((s: { id: string }) => s.id === sheetId);
    expect(hostView.results.responses).toHaveLength(1);
    expect(hostView.results.responses[0].values[fav]).toEqual([1]);

    // Reopening the page hands the student's own values back to the app.
    const again = await openAsStudent(student, id);
    await expect(again.getByLabel("夏")).toBeChecked({ timeout: 20_000 });
    await expect(again.getByLabel("ぶどう")).toBeChecked();
    await expect(again.getByLabel("工夫")).toHaveValue("5");
    await expect(again.locator("#order li").first()).toContainText("調べる");
    await expect(again.locator("#order li").nth(1)).toContainText("発表する");

    // Closing the worksheet stops saving.
    await page.request.post(`/api/decks/${id}/worksheets/${sheetId}/status`, {
      headers,
      data: { status: "closed" },
    });
    const closed = await openAsStudent(student, id);
    await expect(closed.locator("#status")).toHaveText("", { timeout: 20_000 });
    await closed.getByLabel("秋").check();
    await student.waitForTimeout(2500);
    expect((await ownValues(student, id, sheetId))[fav]).toEqual([1]);
  } finally {
    await context.close();
  }
});

test("sample A (web app): the summary text and the chart image are saved and the table comes back", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const { id, sheetId, student, context } = await setup(
    browser,
    page,
    info,
    "chart",
    [field({ id: "memo", label: "メモ", kind: "text" })],
  );
  try {
    // Served as an app on another origin, with the bridge loaded from
    // VHSlide's own /v1/embed-bridge.js as the docs describe.
    const sample = read("docs/embed-samples/sample-table-chart.html");
    expect(sample).toContain("<script>\n      var ITEMS");
    const page_ = sample.replace(
      "<script>\n      var ITEMS",
      `<script src="http://example.com/v1/embed-bridge.js"></script>\n    <script>\n      var ITEMS`,
    );
    // The bridge bytes come from VHSlide's /v1/embed-bridge.js; they are
    // re-served under the app's host only because Chromium blocks a public
    // page from loading scripts off 127.0.0.1 (private network access).
    const served = await page.request.get("/v1/embed-bridge.js");
    expect(served.status()).toBe(200);
    const bridge = await served.text();
    for (const p of [page, student]) {
      await p
        .context()
        .route("http://example.com/sample-a", (route) =>
          route.fulfill({ status: 200, contentType: "text/html", body: page_ }),
        );
      await p
        .context()
        .route("http://example.com/v1/embed-bridge.js", (route) =>
          route.fulfill({
            status: 200,
            contentType: "text/javascript",
            body: bridge,
          }),
        );
    }
    await page.request.post("/api/user-apps", {
      headers,
      data: { kind: "url", name: "見本A", url: "http://example.com/sample-a" },
    });
    await placeListedApp(page, id, "見本A");
    await createLinks(page, ["まとめ（文章）（文章）", "グラフの画像（画像）"]);
    const fieldsA = await sheetFields(page, id, sheetId);
    const byLabelA = new Map(fieldsA.map((f) => [f.label, f]));
    expect(byLabelA.get("まとめ（文章）")).toMatchObject({ kind: "text" });
    expect(byLabelA.get("グラフの画像")).toMatchObject({ kind: "free" });
    const sum = byLabelA.get("まとめ（文章）")!.id;
    const pic = byLabelA.get("グラフの画像")!.id;
    await expect
      .poll(async () => (await savedEmbed(page, id))?.outputs?.length ?? 0)
      .toBe(2);

    const app = await openAsStudent(student, id);
    await expect(app.locator("#status")).toContainText("自動で保存", {
      timeout: 20_000,
    });
    await app.getByLabel("月の数").fill("3");
    await app.getByLabel("水の数").fill("5");
    await expect
      .poll(async () => (await ownValues(student, id, sheetId))[sum], {
        timeout: 30_000,
      })
      .toBe("月：3、火：0、水：5、木：0、金：0（合計 8）");
    await expect
      .poll(async () => String((await ownValues(student, id, sheetId))[pic]), {
        timeout: 30_000,
      })
      .toMatch(/^data:image\/jpeg;base64,\/9j\//);

    // Reopened, the table comes back from the saved summary.
    const again = await openAsStudent(student, id);
    await expect(again.getByLabel("水の数")).toHaveValue("5", {
      timeout: 20_000,
    });
  } finally {
    await context.close();
  }
});

test("the 献立 app, adapted from the public spec alone, saves its summary and chart into the linked fields", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const { id, sheetId, student, context } = await setup(
    browser,
    page,
    info,
    "kondate",
    [field({ id: "memo", label: "メモ", kind: "text" })],
  );
  try {
    await upload(
      page,
      "献立計算",
      read("lessons/katei-kondate/app/kondate-keisan.html"),
    );
    await placeListedApp(page, id, "献立計算");
    await createLinks(page, [
      "まとめ（文章）（文章）",
      "夕食の献立（文章）",
      "まとめの表とグラフ（画像）（画像）",
    ]);
    const fieldsK = await sheetFields(page, id, sheetId);
    const byLabelK = new Map(fieldsK.map((f) => [f.label, f]));
    const matome = byLabelK.get("まとめ（文章）")!.id;
    const yuushoku = byLabelK.get("夕食の献立")!.id;
    const zu = byLabelK.get("まとめの表とグラフ（画像）")!.id;
    await expect
      .poll(async () => (await savedEmbed(page, id))?.outputs?.length ?? 0)
      .toBe(3);

    const app = await openAsStudent(student, id);
    student.on("dialog", (dialog) => void dialog.accept());
    await app.getByRole("button", { name: "教科書の例" }).click();
    await expect
      .poll(
        async () => String((await ownValues(student, id, sheetId))[matome]),
        {
          timeout: 30_000,
        },
      )
      .toContain("【朝食】さけの塩焼き・米飯");
    await expect
      .poll(async () => String((await ownValues(student, id, sheetId))[zu]), {
        timeout: 30_000,
      })
      .toMatch(/^data:image\/jpeg;base64,\/9j\//);
    // Nothing was entered for dinner: that field stays empty.
    expect((await ownValues(student, id, sheetId))[yuushoku]).toBe("");
  } finally {
    await context.close();
  }
});
