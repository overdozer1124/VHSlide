import { test, expect } from "@playwright/test";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blank } from "../../src/model";

// Sharing embedded apps' in-progress states with the class (0.188.0,
// docs/embed-apps.md §9.2), end to end with the 献立 calculator.
//  ① before sharing, a classmate sees no entry point and cannot read
//  ② the host shares from the console (names on): the classmate opens
//     the gallery from the slide, sees the student's live app screen
//     read-only, and cannot write through it
//  ③ updates and clears appear in the open gallery without reopening
//  ④ hiding names removes the real name and id from what the
//     classmate receives; stopping the share closes access at once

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

const lunchValues = (app: ReturnType<Page["frameLocator"]>) =>
  app
    .locator("input")
    .evaluateAll((list) =>
      list.map((input) => (input as HTMLInputElement).value),
    );

test("the host shares in-progress app screens with the class, live and read-only", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(360_000);
  const prefix = `${info.project.name}-share`;
  const context = await browser.newContext(info.project.use);
  const student = await context.newPage();
  const otherContext = await browser.newContext(info.project.use);
  const classmate = await otherContext.newPage();
  try {
    await signIn(page, `${prefix}-host`);
    await signIn(student, `${prefix}-student`);
    await signIn(classmate, `${prefix}-classmate`);
    const created = await page.request.post("/api/decks", {
      headers,
      data: { version: 1, title: "途中状態の共有", slides: [blank(0, 0)] },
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
    const sidebar = page.locator(".embed-sidebar-editor");
    await expect(sidebar).toBeVisible();
    const outputRow = sidebar.locator(".embed-output-row", {
      hasText: "まとめ（文章）",
    });
    await outputRow
      .getByRole("button", { name: "回答欄を追加して結びつける" })
      .click();
    await sidebar.getByLabel("途中状態を保存する").check();
    await expect
      .poll(async () => (await savedEmbed(page, id))?.embed.keepState, {
        timeout: 20_000,
      })
      .toBe(true);
    const element = (await savedEmbed(page, id))!.id;
    const studentId = await userId(student);

    // The student works in the app; the state is stored.
    const app = await openAsStudent(student, id);
    student.on("dialog", (dialog) => void dialog.accept());
    await app.getByRole("button", { name: "教科書の例" }).click();
    await expect
      .poll(async () => (await ownState(student, id, element)) ?? "", {
        timeout: 30_000,
      })
      .toContain(LUNCH);
    const savedState = (await ownState(student, id, element))!;

    // ① Before sharing: no entry point for the classmate, no API access.
    await openAsStudent(classmate, id);
    await expect(
      classmate.getByRole("button", { name: "みんなの画面を見る" }),
    ).toHaveCount(0);
    expect(
      (
        await classmate.request.get(
          `/api/decks/${id}/embed-states/${element}?respondent=${encodeURIComponent(studentId)}`,
        )
      ).status(),
    ).toBe(403);
    expect(
      (
        await (
          await classmate.request.get(`/api/decks/${id}/embed-states`)
        ).json()
      ).states,
    ).toEqual([]);

    // ② The host shares from the console's student slides, names on.
    await page.goto(`/?room=${id}`);
    await page.getByRole("button", { name: "授業コンソール" }).click();
    const controls = page.locator(`[data-embed-share-app="${element}"]`);
    await controls
      .getByRole("button", { name: "生徒に共有する" })
      .click({ timeout: 20_000 });
    await expect(controls).toContainText("生徒に共有中（名前つき）", {
      timeout: 20_000,
    });

    // The classmate opens the gallery from the slide and sees the
    // student's actual app screen, with the name.
    await openAsStudent(classmate, id);
    await classmate
      .getByRole("button", { name: "みんなの画面を見る" })
      .click();
    const gallery = classmate.getByRole("dialog", {
      name: "みんなのアプリ画面（見るだけ）",
    });
    await expect(gallery).toBeVisible();
    const tile = gallery.locator(
      `[data-embed-share-student="${studentId}"]`,
    );
    await expect(tile).toContainText(`${prefix}-studentさん`, {
      timeout: 20_000,
    });
    const tileApp = gallery.frameLocator(
      `[data-embed-share-student="${studentId}"] iframe`,
    );
    await expect
      .poll(async () => await lunchValues(tileApp), { timeout: 30_000 })
      .toContain(LUNCH);

    // Read-only: messages forged from the tile's frame change nothing.
    const tileFrame = await tile.locator("iframe").elementHandle();
    const tileInner = await tileFrame!.contentFrame();
    await tileInner!.evaluate(() => {
      for (let i = 0; i < 3; i++) {
        parent.postMessage(
          { type: "vhslide-embed:state-save", version: 1, state: "HACK" },
          "*",
        );
        parent.postMessage(
          {
            type: "vhslide-embed:output",
            version: 1,
            key: "summary",
            value: { type: "text", text: "HACK" },
          },
          "*",
        );
      }
    });
    await classmate.waitForTimeout(2500);
    expect(await ownState(student, id, element)).toBe(savedState);

    // Enlarged view shows the same screen; back returns to the grid.
    await tile.getByRole("button", { name: "大きく見る" }).click();
    const focusApp = gallery.frameLocator(
      ".embed-share-focus-body iframe",
    );
    await expect
      .poll(async () => await lunchValues(focusApp), { timeout: 30_000 })
      .toContain(LUNCH);
    await gallery.getByRole("button", { name: "一覧にもどる" }).click();
    await expect(tile).toBeVisible({ timeout: 20_000 });

    // ③ Live reflection: clearing the state removes the tile from the
    // open gallery; saving again brings it back.
    expect(
      (
        await student.request.post(`/api/decks/${id}/embed-states/${element}`, {
          headers,
          data: { state: "" },
        })
      ).status(),
    ).toBe(200);
    await expect(tile).toHaveCount(0, { timeout: 40_000 });
    const appAgain = await openAsStudent(student, id);
    await appAgain.getByRole("button", { name: "教科書の例" }).click();
    await expect
      .poll(async () => (await ownState(student, id, element)) ?? "", {
        timeout: 30_000,
      })
      .toContain(LUNCH);
    await expect(tile).toBeVisible({ timeout: 40_000 });
    await expect
      .poll(async () => await lunchValues(tileApp), { timeout: 30_000 })
      .toContain(LUNCH);

    // ④ Names hidden: the open gallery drops the real name, and the API
    // no longer carries the real id or name.
    await controls.getByRole("button", { name: "名前を隠す" }).click();
    await expect(controls).toContainText("生徒に共有中（名前なし）", {
      timeout: 20_000,
    });
    await expect(gallery).not.toContainText(`${prefix}-student`, {
      timeout: 40_000,
    });
    const hidden = (
      await (
        await classmate.request.get(`/api/decks/${id}/embed-states`)
      ).json()
    ).states as { respondentId: string; name?: string }[];
    expect(hidden).toHaveLength(1);
    expect(hidden[0].respondentId).not.toBe(studentId);
    expect(hidden[0].name).toBeUndefined();
    expect(
      (
        await classmate.request.get(
          `/api/decks/${id}/embed-states/${element}?respondent=${encodeURIComponent(studentId)}`,
        )
      ).status(),
    ).toBe(403);
    expect(
      (
        await classmate.request.get(
          `/api/decks/${id}/embed-states/${element}?respondent=${encodeURIComponent(hidden[0].respondentId)}`,
        )
      ).status(),
    ).toBe(200);

    // Stopping the share closes everything at once.
    await controls.getByRole("button", { name: "共有を止める" }).click();
    await expect(gallery).toContainText("先生が共有を終わりました", {
      timeout: 40_000,
    });
    expect(
      (
        await classmate.request.get(
          `/api/decks/${id}/embed-states/${element}?respondent=${encodeURIComponent(hidden[0].respondentId)}`,
        )
      ).status(),
    ).toBe(403);
    await gallery.getByRole("button", { name: "閉じる" }).click();
    await openAsStudent(classmate, id);
    await expect(
      classmate.getByRole("button", { name: "みんなの画面を見る" }),
    ).toHaveCount(0);
  } finally {
    await context.close();
    await otherContext.close();
  }
});
