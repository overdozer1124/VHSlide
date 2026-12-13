import { test, expect, type Page } from "@playwright/test";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";

const headers = { Origin: scopeOrigin };
const FLAT =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwEf/9k=";
const DRAWING = JSON.stringify({ v: 2, flat: FLAT, objects: [], strokes: "" });

async function addGuest(page: Page, id: string, name: string) {
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers,
        data: {
          recipients: [
            {
              email: `${name}@example.test`,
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
}

test("record print report: pictures, charts, date and a bulk print for the host", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(300_000);
  const id = await scopeFixture(page, `${info.project.name}-print-host`);
  const oneName = `${info.project.name}-print-one`;
  const twoName = `${info.project.name}-print-two`;
  await addGuest(page, id, oneName);
  await addGuest(page, id, twoName);

  const created = await page.request.post(`/api/decks/${id}/worksheets`, {
    headers,
    data: {
      title: "ふりかえり",
      description: "",
      fields: [
        {
          id: "draw-field",
          label: "描いた絵",
          section: "",
          kind: "drawing",
          wide: false,
          placeholder: "",
          options: [],
        },
        {
          id: "text-field",
          label: "かんそう",
          section: "",
          kind: "text",
          wide: false,
          placeholder: "",
          options: [],
        },
      ],
    },
  });
  expect(created.status()).toBe(200);
  const sheet = (await created.json()).worksheets[0];
  const drawField = sheet.fields.find(
    (f: { kind: string }) => f.kind === "drawing",
  );
  const textField = sheet.fields.find(
    (f: { kind: string }) => f.kind === "text",
  );
  expect(
    (
      await page.request.post(`/api/decks/${id}/worksheets/${sheet.id}/status`, {
        headers,
        data: { status: "open" },
      })
    ).status(),
  ).toBe(200);

  const board = await page.request.post(`/api/decks/${id}/thinking`, {
    headers,
    data: {
      template: "venn2",
      unit: "individual",
      definition: { title: "比べよう", cardColors: [] },
    },
  });
  expect(board.status()).toBe(200);
  const boardId = (await board.json()).createdId as string;
  const axis = await page.request.post(`/api/decks/${id}/thinking`, {
    headers,
    data: {
      template: "axis2",
      unit: "individual",
      definition: {
        title: "賛成と自信",
        xMin: "反対",
        xMax: "賛成",
        yMin: "自信がない",
        yMax: "自信がある",
        scenes: [{ id: "s1", label: "読む前" }],
        reason: false,
      },
    },
  });
  expect(axis.status()).toBe(200);
  const axisId = (await axis.json()).createdId as string;
  for (const toolId of [boardId, axisId])
    expect(
      (
        await page.request.post(`/api/decks/${id}/thinking/${toolId}/status`, {
          headers,
          data: { status: "open" },
        })
      ).status(),
    ).toBe(200);

  const ctx1 = await browser.newContext({ baseURL: scopeOrigin });
  const s1 = await ctx1.newPage();
  await scopeLogin(s1, oneName);
  expect(
    (
      await s1.request.post(`/api/decks/${id}/worksheets/${sheet.id}/answer`, {
        headers,
        data: {
          patch: true,
          values: { [drawField.id]: DRAWING, [textField.id]: "がんばった" },
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await s1.request.post(`/api/decks/${id}/thinking/${boardId}/card`, {
        headers,
        data: { zone: "a", text: "あてはまる", color: "" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await s1.request.post(`/api/decks/${id}/thinking/${axisId}/point`, {
        headers,
        data: { scene: "s1", value: { x: 0.7, y: 0.6 } },
      })
    ).status(),
  ).toBe(200);
  const ctx2 = await browser.newContext({ baseURL: scopeOrigin });
  const s2 = await ctx2.newPage();
  await scopeLogin(s2, twoName);
  expect(
    (
      await s2.request.post(`/api/decks/${id}/worksheets/${sheet.id}/answer`, {
        headers,
        data: { patch: true, values: { [textField.id]: "つかれた" } },
      })
    ).status(),
  ).toBe(200);

  await page.goto(`/?room=${id}`);
  await page.getByRole("button", { name: "授業コンソール" }).click();
  await page.getByRole("tab", { name: "学びの記録", exact: true }).click();
  const screen = page.locator(".learning-record");
  await expect(screen.locator(".record-students button")).toHaveCount(2, {
    timeout: 15_000,
  });
  await screen
    .locator(".record-students button", { hasText: oneName })
    .click();
  await expect(screen.locator(".record-timeline")).toContainText("がんばった");

  // Single-student print: the report carries the date, the drawing as
  // a picture, the board as a chart and the axis plot. Stub out
  // window.print so the headless browser does not fire afterprint
  // and unmount the report before it can be inspected.
  await page.evaluate(() => {
    window.print = () => undefined;
  });
  await screen.getByRole("button", { name: "印刷・PDF", exact: true }).click();
  const single = page.locator(".print-export.learning-record-print");
  await expect(single.locator(".print-student")).toHaveCount(1);
  await expect(single).toContainText("出力日：");
  await expect(single).toContainText(`${oneName}さんの学びの記録`);
  const img = single.locator("img.record-print-img");
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute("src", FLAT);
  await expect(single.locator(".thinking-board")).toHaveCount(1);
  await expect(single.locator(".thinking-board")).toContainText("あてはまる");
  await expect(
    single.locator('.record-point-chart svg[aria-label="2軸チャート"]'),
  ).toHaveCount(1);
  await expect(single).not.toContainText("つかれた");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(single).toHaveCount(0);

  // Bulk print: one section per student, in the record's order.
  await screen
    .getByRole("button", { name: "全員分を印刷・PDF", exact: true })
    .click();
  const bulk = page.locator(".print-export.learning-record-print");
  await expect(bulk.locator(".print-student")).toHaveCount(2);
  await expect(bulk.locator(".print-student h1")).toHaveText([
    `${oneName}さんの学びの記録`,
    `${twoName}さんの学びの記録`,
  ]);
  await expect(bulk).toContainText("つかれた");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
});
