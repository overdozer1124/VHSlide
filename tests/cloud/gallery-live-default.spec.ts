import { test, expect } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { WebSocket } from "ws";
import * as Y from "yjs";
import { blank } from "../../src/model";
import {
  applyDeckChange,
  fromBase64,
  readSharedDeck,
  toBase64,
} from "../../src/sharedDeck";
import { COLLABORATION_PROTOCOL } from "../../src/collaborationProtocol";

// Sharing answers defaults to auto-update (live): the console's
// 「保存された回答を自動更新」 starts checked, a plain publish is a
// live share, and an answer saved after publishing shows up in the
// shared workspace without re-publishing.

const origin = "http://127.0.0.1:3187";
const headers = { Origin: origin };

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

/** Adds the worksheet field element to the deck's first slide through
 * the same live-update channel the app itself uses. */
async function placeField(page: Page, id: string, element: unknown) {
  const state = await (await page.request.get(`/api/decks/${id}`)).json();
  const doc = new Y.Doc();
  Y.applyUpdate(doc, fromBase64(state.state));
  const before = readSharedDeck(doc);
  let update!: Uint8Array;
  doc.on("update", (u) => (update = u));
  const slide = { ...before.slides[0], elements: [element] };
  applyDeckChange(doc, before, { ...before, slides: [slide] });
  const cookies = (await page.context().cookies())
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const ws = new WebSocket(`ws://127.0.0.1:3187/api/decks/${id}/live`, {
    headers: { Origin: origin, Cookie: cookies },
  });
  try {
    await new Promise<void>((resolve, reject) => {
      ws.once("error", reject);
      ws.once("open", () => {
        ws.on("message", (m, binary) => {
          if (!binary && JSON.parse(m.toString()).type === "ack") resolve();
        });
        ws.send(
          JSON.stringify({
            type: "update",
            id: crypto.randomUUID(),
            protocol: COLLABORATION_PROTOCOL,
            update: toBase64(update),
          }),
        );
      });
    });
  } finally {
    ws.close();
  }
}

test("publishing from the console is a live share by default", async ({
  page,
  browser,
}, info: TestInfo) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const prefix = `${info.project.name}-livedef`;
  const context = await browser.newContext(info.project.use);
  const student = await context.newPage();
  try {
    await signIn(page, `${prefix}-host`);
    await signIn(student, `${prefix}-student`);
    const created = await page.request.post("/api/decks", {
      headers,
      data: { version: 1, title: "自動更新の既定", slides: [blank(0, 0)] },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    await join(page, student, id);

    const field = {
      id: "memo",
      label: "メモ",
      kind: "text",
      options: [],
      placeholder: "",
      section: "",
      wide: true,
    };
    const response = await page.request.post(`/api/decks/${id}/worksheets`, {
      headers,
      data: { title: "記録", description: "", fields: [field] },
    });
    expect(response.status()).toBe(200);
    const sheet = (await response.json()).worksheets[0];
    expect(
      (
        await page.request.post(
          `/api/decks/${id}/worksheets/${sheet.id}/status`,
          { headers, data: { status: "open" } },
        )
      ).status(),
    ).toBe(200);
    const answer = (text: string) =>
      student.request.post(`/api/decks/${id}/worksheets/${sheet.id}/answer`, {
        headers,
        data: { values: { memo: text }, patch: true },
      });
    expect((await answer("最初の回答")).status()).toBe(200);
    await placeField(page, id, {
      id: "el-live",
      type: "shape",
      shape: "rect",
      x: 20,
      y: 20,
      w: 600,
      h: 300,
      fill: "none",
      stroke: "#000000",
      text: "",
      fontSize: 20,
      responseField: {
        source: "worksheet",
        deckId: id,
        worksheetId: sheet.id,
        field,
        showLabel: true,
      },
    });

    // Publish from the console without touching the options: the
    // auto-update checkbox starts checked.
    await page.goto(`/?room=${id}`);
    await page.getByRole("button", { name: "授業コンソール" }).click();
    const consoleView = page.getByRole("region", { name: "授業コンソール" });
    await expect(
      consoleView.getByRole("checkbox", {
        name: "保存された回答を自動更新",
      }),
    ).toBeChecked();
    // Sharing always starts anonymous: no names option before publishing.
    await expect(
      consoleView.getByRole("checkbox", { name: /氏名を表示/ }),
    ).toHaveCount(0);
    await consoleView
      .getByRole("button", { name: "このスライドの回答を全員に共有" })
      .click();
    await expect
      .poll(async () => {
        const data = await (
          await page.request.get(`/api/decks/${id}/gallery`)
        ).json();
        return data.galleries?.[0]?.live ?? data.gallery?.live;
      })
      .toBe(true);

    // An answer saved after publishing reaches the shared workspace.
    expect((await answer("更新された回答")).status()).toBe(200);
    await student.goto(`/?room=${id}`);
    await student
      .getByRole("button", { name: "共有された回答スライド", exact: true })
      .click({ timeout: 30_000 });
    const workspace = student.getByRole("dialog", {
      name: "共有された回答スライド",
    });
    await expect(workspace).toBeVisible();
    await expect(workspace).toContainText("更新された回答");

    // Names switch on the running share: the student's open workspace
    // follows without re-publishing, in both directions.
    const studentName = `${prefix}-student`;
    await expect(workspace).toContainText("回答 1");
    await expect(workspace).not.toContainText(studentName);
    const namesToggle = consoleView
      .getByLabel("共有中のスライド")
      .getByRole("checkbox", { name: /の氏名を表示$/ });
    await expect(namesToggle).not.toBeChecked();
    await namesToggle.click();
    await expect(namesToggle).toBeChecked();
    await expect(workspace).toContainText(studentName, { timeout: 20_000 });
    await namesToggle.click();
    await expect(namesToggle).not.toBeChecked();
    await expect(workspace).not.toContainText(studentName, {
      timeout: 20_000,
    });

    // The answer-slides panel has the same switch.
    await page.goto(`/?room=${id}`);
    await page.getByRole("button", { name: "フォーム", exact: true }).click();
    const panel = page.locator(".activity-panel");
    await panel.getByRole("tab", { name: "共有・提示", exact: true }).click();
    await panel.getByRole("tab", { name: "回答スライド", exact: true }).click();
    const panelToggle = panel
      .getByLabel("共有中のスライド")
      .getByRole("checkbox", { name: /の氏名を表示$/ });
    // The shared list's switch is the panel's only names option.
    await expect(
      panel.getByRole("checkbox", { name: /氏名を表示/ }),
    ).toHaveCount(1);
    await panelToggle.click();
    await expect(panelToggle).toBeChecked();
    await expect(workspace).toContainText(studentName, { timeout: 20_000 });

    // A share started from the panel is anonymous again.
    await panel.getByRole("button", { name: "すべての共有を停止" }).click();
    await expect(
      panel.getByRole("checkbox", { name: /氏名を表示/ }),
    ).toHaveCount(0);
    await panel.locator(".gallery-slide-choice").first().click();
    await panel
      .getByRole("button", { name: "選択したスライドの回答を全員に共有" })
      .click();
    await expect(panelToggle).toBeVisible();
    await expect(panelToggle).not.toBeChecked();
    const republished = await (
      await student.request.get(`/api/decks/${id}/gallery`)
    ).json();
    expect(republished.galleries[0].names).toBe(false);
    expect(JSON.stringify(republished)).not.toContain(studentName);
  } finally {
    await context.close();
  }
});
