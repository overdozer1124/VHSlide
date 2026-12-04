import { test, expect } from "@playwright/test";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blank } from "../../src/model";

// In-progress states of embedded apps (docs/embed-apps.md §9), end to end
// with the first real app (the 献立 calculator), which already declares
// wantsState and restores from ready.state. VHSlide knows nothing about it.
//  ① a student's state is saved and comes back after leaving and returning
//  ② the host opens it view-only from the console; nothing it does changes
//     the student's record
//  ③ another student cannot read it
//  ④ with keepState off, nothing is saved

const origin = "http://127.0.0.1:3187";
const headers = { Origin: origin };
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const kondate = readFileSync(
  path.join(root, "lessons/katei-kondate/app/kondate-keisan.html"),
  "utf8",
);
const NOTE = "このアプリの入力は保存され、先生も見ることができます";
const LUNCH = "チキンソテーサンドイッチ";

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
async function userId(page: Page) {
  return (await (await page.request.get("/api/session")).json()).user
    .id as string;
}

async function join(page: Page, student: Page, id: string) {
  const invite = await page.request.post(`/api/decks/${id}/invite`, {
    headers,
  });
  const token = new URL((await invite.json()).url).searchParams.get("join");
  const joined = await (
    await student.request.post(`/api/invites/${token}/accept`, { headers })
  ).json();
  if (joined.requestId)
    expect(
      (
        await page.request.post(`/api/decks/${id}/join-requests/approve`, {
          headers,
          data: { requestIds: [joined.requestId] },
        })
      ).status(),
    ).toBe(200);
}

/** Host work with two students, an open worksheet and the uploaded app placed. */
async function setup(
  browser: Browser,
  page: Page,
  info: TestInfo,
  prefix: string,
) {
  const context = await browser.newContext(info.project.use);
  const student = await context.newPage();
  const otherContext = await browser.newContext(info.project.use);
  const classmate = await otherContext.newPage();
  await signIn(page, `${prefix}-host`);
  await signIn(student, `${prefix}-student`);
  await signIn(classmate, `${prefix}-classmate`);
  const created = await page.request.post("/api/decks", {
    headers,
    data: { version: 1, title: "途中状態", slides: [blank(0, 0)] },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await join(page, student, id);
  await join(page, classmate, id);
  const sheetResponse = await page.request.post(`/api/decks/${id}/worksheets`, {
    headers,
    data: {
      title: "アプリの記録",
      description: "",
      fields: [
        {
          id: "matome",
          label: "まとめ",
          kind: "text",
          options: [],
          placeholder: "",
          section: "",
          wide: true,
        },
      ],
    },
  });
  expect(sheetResponse.status()).toBe(200);
  const sheet = (await sheetResponse.json()).worksheets[0];
  await page.request.post(`/api/decks/${id}/worksheets/${sheet.id}/status`, {
    headers,
    data: { status: "open" },
  });
  expect(
    (
      await page.request.post("/api/user-apps", {
        headers,
        data: { kind: "upload", name: "献立計算", html: kondate },
      })
    ).status(),
  ).toBe(201);
  await page.goto(`/?room=${id}`);
  await page.getByRole("button", { name: "フォーム", exact: true }).click();
  await page
    .getByRole("dialog", { name: "ワークシート", exact: true })
    .getByRole("tab", { name: "アプリ" })
    .click();
  await page
    .getByRole("dialog", { name: "アプリ", exact: true })
    .locator(".embed-card", { hasText: "献立計算" })
    .getByRole("button", { name: "配置", exact: true })
    .click();
  await expect(page.locator(".embed-sidebar-editor")).toBeVisible();
  return {
    id,
    sheetId: sheet.id as string,
    student,
    classmate,
    close: async () => {
      await context.close();
      await otherContext.close();
    },
  };
}

async function savedEmbed(page: Page, id: string) {
  const deck = (
    await (await page.request.get(`/api/decks/${id}/backup`)).json()
  ).deck;
  const element = deck.slides[0].elements.find(
    (e: { embed?: unknown }) => e.embed,
  );
  return element as
    | {
        id: string;
        embed: {
          keepState?: boolean;
          outputs?: { key: string; fieldId: string }[];
          declared?: unknown[];
        };
      }
    | undefined;
}

async function openAsStudent(student: Page, id: string) {
  await student.goto(`/?room=${id}`);
  const frame = student.locator(".slide-embed iframe").first();
  await expect(async () => {
    await student.locator(".slide-card").first().click();
    await expect(frame).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  return student.frameLocator(".slide-embed iframe").first();
}

async function ownState(student: Page, id: string, element: string) {
  return (
    await (
      await student.request.get(`/api/decks/${id}/embed-states/${element}`)
    ).json()
  ).state as string | null;
}
async function ownValues(student: Page, id: string, sheetId: string) {
  const data = await (
    await student.request.get(`/api/decks/${id}/worksheets`)
  ).json();
  return (data.worksheets.find((s: { id: string }) => s.id === sheetId)?.own
    ?.values ?? {}) as Record<string, unknown>;
}
const lunchValues = (app: ReturnType<Page["frameLocator"]>) =>
  app
    .locator("input")
    .evaluateAll((list) =>
      list.map((input) => (input as HTMLInputElement).value),
    );

test("a student's in-progress state comes back, the host views it read-only, and classmates cannot read it", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(240_000);
  const prefix = `${info.project.name}-keep`;
  const { id, sheetId, student, classmate, close } = await setup(
    browser,
    page,
    info,
    prefix,
  );
  try {
    // The host links the summary and turns on keepState in the sidebar.
    const sidebar = page.locator(".embed-sidebar-editor");
    const outputRow = sidebar.locator(".embed-output-row", {
      hasText: "まとめ（文章）",
    });
    const add = outputRow.getByRole("button", { name: "回答欄を追加して結びつける" });
    await expect(add).toBeVisible({ timeout: 20_000 });
    await add.click();
    await expect(outputRow.getByText("保存先：")).toBeVisible({ timeout: 20_000 });
    await sidebar.getByLabel("途中状態を保存する").check();
    await expect
      .poll(async () => (await savedEmbed(page, id))?.embed.keepState, {
        timeout: 20_000,
      })
      .toBe(true);
    const element = (await savedEmbed(page, id))!.id;
    await expect
      .poll(
        async () =>
          (await savedEmbed(page, id))?.embed.outputs?.find(
            (o) => o.key === "summary",
          )?.fieldId ?? "",
        { timeout: 20_000 },
      )
      .not.toBe("");
    const summaryField = (await savedEmbed(page, id))!.embed.outputs!.find(
      (o) => o.key === "summary",
    )!.fieldId;

    // ① The student sees the notice, works, and the state is stored.
    const app = await openAsStudent(student, id);
    await expect(student.locator(".slide-embed-state-note")).toHaveText(NOTE);
    student.on("dialog", (dialog) => void dialog.accept());
    await app.getByRole("button", { name: "教科書の例" }).click();
    await expect
      .poll(async () => (await ownState(student, id, element)) ?? "", {
        timeout: 30_000,
      })
      .toContain(LUNCH);
    await expect
      .poll(
        async () =>
          String((await ownValues(student, id, sheetId))[summaryField]),
        {
          timeout: 30_000,
        },
      )
      .toContain("【朝食】");
    const savedState = (await ownState(student, id, element))!;
    const savedValues = await ownValues(student, id, sheetId);

    // Leaving the page (a full reload) and coming back restores the app.
    await student.goto("about:blank");
    const again = await openAsStudent(student, id);
    await expect
      .poll(async () => await lunchValues(again), { timeout: 20_000 })
      .toContain(LUNCH);

    // ③ A classmate cannot read it, neither through the API nor the app.
    const studentId = await userId(student);
    expect(
      (
        await classmate.request.get(
          `/api/decks/${id}/embed-states/${element}?respondent=${encodeURIComponent(studentId)}`,
        )
      ).status(),
    ).toBe(403);
    expect(await ownState(classmate, id, element)).toBeNull();
    expect(
      (
        await (
          await classmate.request.get(`/api/decks/${id}/embed-states`)
        ).json()
      ).states,
    ).toEqual([]);
    const theirs = await openAsStudent(classmate, id);
    await expect(
      theirs.getByRole("button", { name: "教科書の例" }),
    ).toBeVisible({
      timeout: 20_000,
    });
    await classmate.waitForTimeout(1500);
    expect(await lunchValues(theirs)).not.toContain(LUNCH);

    // ② The host opens it read-only from the console's learning record.
    await page.goto(`/?room=${id}`);
    await page.getByRole("button", { name: "授業コンソール" }).click();
    await page.getByRole("tab", { name: "学びの記録", exact: true }).click();
    const screen = page.locator(".learning-record");
    await screen
      .locator(".record-students button", { hasText: `${prefix}-student` })
      .click({ timeout: 20_000 });
    const row = screen.locator(`[data-embed-state-app="${element}"]`);
    await expect(row).toContainText("途中状態あり（最終保存", {
      timeout: 20_000,
    });
    await row.getByRole("button", { name: "アプリで見る" }).click();
    const dialog = page.getByRole("dialog", {
      name: /さんのアプリの状態（見るだけ）/,
    });
    await expect(dialog).toBeVisible();
    const view = dialog.frameLocator("iframe");
    await expect(view.locator("#viewTag")).toHaveText(
      `${prefix}-studentさんの入力（見るだけ）`,
      { timeout: 20_000 },
    );
    await expect
      .poll(async () => await lunchValues(view), { timeout: 20_000 })
      .toContain(LUNCH);
    // The app's own tools are hidden and its panel is inert in view-only mode.
    await expect(view.getByRole("button", { name: "教科書の例" })).toBeHidden();
    // Even an app that ignores readonly cannot write: messages sent from the
    // frame while the host views are refused by VHSlide.
    const frame = await dialog.locator("iframe").elementHandle();
    const inner = await frame!.contentFrame();
    await inner!.evaluate(() => {
      for (let i = 0; i < 3; i++) {
        parent.postMessage(
          { type: "vhslide-embed:state-save", version: 1, state: "HOST" },
          "*",
        );
        parent.postMessage(
          {
            type: "vhslide-embed:output",
            version: 1,
            key: "summary",
            value: "HOST",
          },
          "*",
        );
      }
    });
    await page.waitForTimeout(4000);
    expect(await ownState(student, id, element)).toBe(savedState);
    expect(await ownValues(student, id, sheetId)).toEqual(savedValues);
    await dialog.getByRole("button", { name: "閉じる" }).click();
    await expect(dialog).toBeHidden();
  } finally {
    await close();
  }
});

test("with keepState off nothing is saved and no notice is shown", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const prefix = `${info.project.name}-nokeep`;
  const { id, student, close } = await setup(browser, page, info, prefix);
  try {
    await expect
      .poll(
        async () => (await savedEmbed(page, id))?.embed.declared?.length ?? 0,
        {
          timeout: 30_000,
        },
      )
      .toBeGreaterThan(0);
    const element = (await savedEmbed(page, id))!;
    expect(element.embed.keepState).toBeUndefined();
    const app = await openAsStudent(student, id);
    student.on("dialog", (dialog) => void dialog.accept());
    await app.getByRole("button", { name: "教科書の例" }).click();
    await student.waitForTimeout(6000);
    await expect(student.locator(".slide-embed-state-note")).toHaveCount(0);
    expect(await ownState(student, id, element.id)).toBeNull();
    expect(
      (
        await (
          await student.request.get(`/api/decks/${id}/embed-states`)
        ).json()
      ).states,
    ).toEqual([]);
    // Coming back starts empty: the app keeps its other means (files).
    await student.goto("about:blank");
    const again = await openAsStudent(student, id);
    await expect(again.getByRole("button", { name: "教科書の例" })).toBeVisible(
      {
        timeout: 20_000,
      },
    );
    await student.waitForTimeout(1500);
    expect(await lunchValues(again)).not.toContain(LUNCH);
  } finally {
    await close();
  }
});
