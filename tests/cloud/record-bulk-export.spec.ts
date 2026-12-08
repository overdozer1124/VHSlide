import { test, expect } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { WebSocket } from "ws";
import * as Y from "yjs";
import { blank } from "../../src/model";
import { createTable, cellKey } from "../../src/tableData";
import {
  applyDeckChange,
  fromBase64,
  readSharedDeck,
  toBase64,
} from "../../src/sharedDeck";
import { COLLABORATION_PROTOCOL } from "../../src/collaborationProtocol";

// Bulk CSV export for AI evaluation: everyone's answers in one
// file, the rubric taken from the rubric table on the slides, and
// a choice of how students are identified (name + number, number
// only, name only).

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

async function placeFieldOnSecondSlide(
  page: Page,
  id: string,
  element: unknown,
) {
  const state = await (await page.request.get(`/api/decks/${id}`)).json();
  const doc = new Y.Doc();
  Y.applyUpdate(doc, fromBase64(state.state));
  const before = readSharedDeck(doc);
  let update!: Uint8Array;
  doc.on("update", (u) => (update = u));
  const slide = { ...before.slides[1], elements: [element] };
  applyDeckChange(doc, before, {
    ...before,
    slides: [before.slides[0], slide],
  });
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

test("bulk CSV carries the slide rubric and the chosen identity", async ({
  page,
  browser,
}, info: TestInfo) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(180_000);
  const prefix = `${info.project.name}-bulk`;
  const studentName = `${prefix}-student`;
  const context = await browser.newContext(info.project.use);
  const student = await context.newPage();
  try {
    await signIn(page, `${prefix}-host`);
    await signIn(student, studentName);

    const table = createTable(2, 4, () => crypto.randomUUID());
    const setCell = (r: number, c: number, text: string) => {
      table.cells[cellKey(table.rows[r], table.columns[c])] = text;
    };
    setCell(0, 0, "観点");
    setCell(0, 1, "A　十分満足できる");
    setCell(0, 2, "B　おおむね満足できる");
    setCell(0, 3, "C　努力を要する");
    setCell(1, 0, "栄養バランス");
    setCell(1, 1, "3つのグループをそろえて説明できる");
    setCell(1, 2, "3つのグループをそろえられる");
    setCell(1, 3, "グループがそろっていない");
    const rubricSlide = {
      ...blank(0, 0),
      title: "ルーブリック",
      elements: [
        {
          id: "el-rubric",
          type: "table",
          x: 40,
          y: 120,
          w: 880,
          h: 320,
          fontSize: 24,
          color: "#173d38",
          fill: "#ffffff",
          stroke: "#79958b",
          textAlign: "left",
          table,
        },
      ],
    };
    const created = await page.request.post("/api/decks", {
      headers,
      data: {
        version: 1,
        title: "一括出力の確認",
        slides: [rubricSlide, blank(1, 0)],
      },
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
    await placeFieldOnSecondSlide(page, id, {
      id: "el-memo",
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
        await student.request.post(
          `/api/decks/${id}/worksheets/${sheet.id}/answer`,
          {
            headers,
            data: { values: { memo: "野菜を多く取り入れました" }, patch: true },
          },
        )
      ).status(),
    ).toBe(200);

    await page.goto(`/?room=${id}`);
    await page.getByRole("button", { name: "授業コンソール" }).click();
    await page
      .getByRole("tab", { name: "学びの記録", exact: true })
      .click();
    await page
      .getByRole("button", { name: "全員分を一括CSV出力" })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "全員分を一括CSV出力",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("ルーブリックが付く項目：1件");

    const firstDownload = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "CSVをダウンロード" }).click();
    const firstPath = await (await firstDownload).path();
    const withName = readFileSync(firstPath!, "utf-8");
    expect(withName).toContain('"生徒番号","生徒名"');
    expect(withName).toContain(studentName);
    expect(withName).toContain("野菜を多く取り入れました");
    expect(withName).toContain("観点：栄養バランス");
    expect(withName).toContain("A　十分満足できる：3つのグループをそろえて説明できる");
    expect(withName).toContain('"評価","コメント"');

    await page
      .getByRole("button", { name: "全員分を一括CSV出力" })
      .click();
    await dialog.getByLabel("番号だけ（名前は出しません）").check();
    const secondDownload = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "CSVをダウンロード" }).click();
    const secondPath = await (await secondDownload).path();
    const numberOnly = readFileSync(secondPath!, "utf-8");
    expect(numberOnly).toContain('"生徒番号","時間"');
    expect(numberOnly).not.toContain(studentName);
    expect(numberOnly).not.toContain("生徒名");
    expect(numberOnly).toContain("野菜を多く取り入れました");
    expect(numberOnly).toContain("観点：栄養バランス");
  } finally {
    await context.close();
  }
});
