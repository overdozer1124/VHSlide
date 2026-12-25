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

// A long answer on a shared slide must stay readable: in the shared
// workspace the answer text is a scrollable block (not a disabled
// textarea), so text that overflows the field can be scrolled to.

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
  return slide;
}

test("an overflowing answer stays readable on the shared slide", async ({
  page,
  browser,
}, info: TestInfo) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const prefix = `${info.project.name}-overflow`;
  const nameA = `${prefix}-student`;
  const context = await browser.newContext(info.project.use);
  const student = await context.newPage();
  try {
    await signIn(page, `${prefix}-host`);
    await signIn(student, nameA);
    const created = await page.request.post("/api/decks", {
      headers,
      data: { version: 1, title: "あふれる回答", slides: [blank(0, 0)] },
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
    const longText = Array.from(
      { length: 24 },
      (_, i) => `${i + 1}行目の文です`,
    ).join("\n");
    expect(
      (
        await student.request.post(
          `/api/decks/${id}/worksheets/${sheet.id}/answer`,
          { headers, data: { values: { memo: longText }, patch: true } },
        )
      ).status(),
    ).toBe(200);
    const slide = await placeField(page, id, {
      id: "el-overflow",
      type: "shape",
      shape: "rect",
      x: 20,
      y: 20,
      w: 600,
      h: 140,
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
    expect(
      (
        await page.request.post(`/api/decks/${id}/gallery/publish`, {
          headers,
          data: {
            slide,
            append: true,
            participants: null,
            names: true,
            live: true,
          },
        })
      ).status(),
    ).toBe(200);

    await student.goto(`/?room=${id}`);
    await student
      .getByRole("button", { name: "共有された回答スライド", exact: true })
      .click({ timeout: 30_000 });
    const workspace = student.getByRole("dialog", {
      name: "共有された回答スライド",
    });
    await expect(workspace).toBeVisible();
    await workspace
      .getByRole("button", { name: `${nameA}の回答を閲覧` })
      .first()
      .click();
    const detail = workspace.locator(".response-workspace-detail");
    const text = detail.locator(".worksheet-preview-text");
    await expect(text).toHaveCount(1);
    await expect(text).toContainText("24行目の文です");
    const metrics = await text.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      overflowY: getComputedStyle(el).overflowY,
    }));
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    expect(metrics.overflowY).toBe("auto");
    const scrolled = await text.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    expect(scrolled).toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});
