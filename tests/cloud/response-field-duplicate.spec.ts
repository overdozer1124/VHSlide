import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import * as Y from "yjs";
import { blank } from "../../src/model";
import { fromBase64, readSharedDeck } from "../../src/sharedDeck";
const headers = { Origin: "http://127.0.0.1:3187" };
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

test("duplicating a placed worksheet field creates an independent field", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  const context = await browser.newContext(info.project.use);
  const guest = await context.newPage();
  try {
    await signIn(page, "dup-host");
    await signIn(guest, "dup-guest");
    const created = await page.request.post("/api/decks", {
      headers,
      data: { version: 1, title: "回答欄の複製", slides: [blank(0, 0)] },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    expect(
      (
        await page.request.post(`/api/decks/${id}/worksheets`, {
          headers,
          data: {
            title: "振り返り",
            description: "",
            fields: [
              {
                id: "q1",
                label: "感想",
                kind: "text",
                options: [],
                placeholder: "",
                section: "",
                wide: true,
              },
            ],
          },
        })
      ).status(),
    ).toBe(200);
    const sheets = async () =>
      (await (await page.request.get(`/api/decks/${id}/worksheets`)).json())
        .worksheets;
    const sheet = (await sheets())[0];
    expect(
      (
        await page.request.post(
          `/api/decks/${id}/worksheets/${sheet.id}/status`,
          { headers, data: { status: "open" } },
        )
      ).status(),
    ).toBe(200);
    const invite = await page.request.post(`/api/decks/${id}/invite`, {
      headers,
    });
    const token = new URL((await invite.json()).url).searchParams.get("join");
    const accepted = await guest.request.post(`/api/invites/${token}/accept`, {
      headers,
    });
    const join = await accepted.json();
    if (join.requestId)
      expect(
        (
          await page.request.post(`/api/decks/${id}/join-requests/approve`, {
            headers,
            data: { requestIds: [join.requestId] },
          })
        ).status(),
      ).toBe(200);

    await page.goto(`/?room=${id}`);
    await page.locator(".thumbnail").first().click();
    await page.getByRole("button", { name: "フォーム", exact: true }).click();
    await page
      .getByRole("tab", { name: "回答欄を追加", exact: true })
      .click();
    const tools = page.getByRole("region", {
      name: "回答欄の追加",
      exact: true,
    });
    await tools
      .getByRole("button", { name: "作成済みの項目を使う", exact: true })
      .click();
    await page.getByLabel("配置するワークシート").selectOption(sheet.id);
    await page.getByLabel("配置する入力項目").selectOption("q1");
    await tools
      .getByRole("button", { name: "スライドに追加", exact: true })
      .click();
    const placed = page.locator(".editor-page-current [data-response-field]");
    await expect(placed).toHaveCount(1);

    const deckFieldIds = async () => {
      const response = await (
        await page.request.get(`/api/decks/${id}`)
      ).json();
      const doc = new Y.Doc();
      Y.applyUpdate(doc, fromBase64(response.state));
      const book = readSharedDeck(doc);
      doc.destroy();
      return book.slides
        .flatMap((s) => s.elements)
        .filter((e) => e.responseField?.source === "worksheet")
        .map(
          (e) =>
            (
              e.responseField as {
                source: "worksheet";
                field: { id: string };
              }
            ).field.id,
        );
    };
    await expect.poll(deckFieldIds).toEqual(["q1"]);

    // Duplicate (複製) registers a new field in the same worksheet and
    // rebinds the copy to it. Placing the field selects it, so the
    // inspector is already showing it — no canvas interaction needed (taps
    // on the field itself enter its input and never settle on touch). The
    // quick actions are on the element-settings side of the switch.
    await page.getByRole("tab", { name: "要素の設定", exact: true }).click();
    const quickDuplicate = page
      .locator(".inspector-quick-actions")
      .getByRole("button", { name: "複製", exact: true });
    await expect(quickDuplicate).toBeVisible();
    await quickDuplicate.click();
    await expect
      .poll(async () => (await sheets())[0].fields.length)
      .toBe(2);
    const fields = (await sheets())[0].fields;
    const copy = fields.find((f: { id: string }) => f.id !== "q1");
    expect(copy.label).toBe("感想（コピー）");
    expect(copy.kind).toBe("text");
    await expect
      .poll(deckFieldIds, { timeout: 15000 })
      .toEqual(expect.arrayContaining(["q1", copy.id]));
    await expect
      .poll(async () => (await deckFieldIds()).length, { timeout: 15000 })
      .toBe(2);
    await expect(placed).toHaveCount(2);

    // Copy & paste mints yet another independent field. The copy is a newly
    // selected element, so the switch is back on its dedicated editor.
    await page.getByRole("tab", { name: "要素の設定", exact: true }).click();
    await page.getByRole("button", { name: "コピー", exact: true }).click();
    await page.getByRole("button", { name: "貼り付け", exact: true }).click();
    await expect
      .poll(async () => (await sheets())[0].fields.length, {
        timeout: 15000,
      })
      .toBe(3);
    await expect
      .poll(async () => (await deckFieldIds()).length, { timeout: 15000 })
      .toBe(3);
    expect(new Set(await deckFieldIds()).size).toBe(3);

    // Answers land under their own fields only (one full-form submit,
    // as the worksheet client sends it).
    expect(
      (
        await guest.request.post(
          `/api/decks/${id}/worksheets/${sheet.id}/answer`,
          {
            headers,
            data: {
              values: { q1: "元の欄の回答", [copy.id]: "複製の欄の回答" },
            },
          },
        )
      ).status(),
    ).toBe(200);
    const hostSheet = (await sheets())[0];
    const byField = new Map<string, string[]>();
    for (const row of hostSheet.results.responses)
      for (const [key, value] of Object.entries(row.values))
        if (typeof value === "string")
          byField.set(key, [...(byField.get(key) ?? []), value]);
    expect(byField.get("q1")).toEqual(["元の欄の回答"]);
    expect(byField.get(copy.id)).toEqual(["複製の欄の回答"]);
  } finally {
    await context.close();
  }
});

test("duplicating a page or a row also separates worksheet fields", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signIn(page, "dup-two-host");
  const created = await page.request.post("/api/decks", {
    headers,
    data: { version: 1, title: "ページ複製と回答欄", slides: [blank(0, 0)] },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  expect(
    (
      await page.request.post(`/api/decks/${id}/worksheets`, {
        headers,
        data: {
          title: "振り返り",
          description: "",
          fields: [
            {
              id: "q1",
              label: "感想",
              kind: "text",
              options: [],
              placeholder: "",
              section: "",
              wide: true,
            },
          ],
        },
      })
    ).status(),
  ).toBe(200);
  const sheets = async () =>
    (await (await page.request.get(`/api/decks/${id}/worksheets`)).json())
      .worksheets;
  const sheet = (await sheets())[0];
  expect(
    (
      await page.request.post(`/api/decks/${id}/worksheets/${sheet.id}/status`, {
        headers,
        data: { status: "open" },
      })
    ).status(),
  ).toBe(200);

  await page.goto(`/?room=${id}`);
  await page.locator(".thumbnail").first().click();
  await page.getByRole("button", { name: "フォーム", exact: true }).click();
  await page.getByRole("tab", { name: "回答欄を追加", exact: true }).click();
  const tools = page.getByRole("region", { name: "回答欄の追加", exact: true });
  await tools
    .getByRole("button", { name: "作成済みの項目を使う", exact: true })
    .click();
  await page.getByLabel("配置するワークシート").selectOption(sheet.id);
  await page.getByLabel("配置する入力項目").selectOption("q1");
  await tools
    .getByRole("button", { name: "スライドに追加", exact: true })
    .click();
  await expect(
    page.locator(".editor-page-current [data-response-field]"),
  ).toHaveCount(1);

  const deckFieldIds = async () => {
    const response = await (await page.request.get(`/api/decks/${id}`)).json();
    const doc = new Y.Doc();
    Y.applyUpdate(doc, fromBase64(response.state));
    const book = readSharedDeck(doc);
    doc.destroy();
    return book.slides
      .flatMap((s) => s.elements)
      .filter((e) => e.responseField?.source === "worksheet")
      .map(
        (e) =>
          (e.responseField as { source: "worksheet"; field: { id: string } })
            .field.id,
      );
  };
  await expect.poll(deckFieldIds).toEqual(["q1"]);

  // Row duplication: the copied row's field becomes a new field too.
  await page
    .getByRole("button", { name: "1段目の横のページをひらく" })
    .click({ button: "right" });
  const rowMenu = page.getByRole("menu", { name: "1段目の操作", exact: true });
  await expect(rowMenu).toBeVisible();
  await rowMenu
    .getByRole("menuitem", { name: "この段をまとめて複製", exact: true })
    .click();
  await expect
    .poll(async () => (await sheets())[0].fields.length, { timeout: 15000 })
    .toBe(2);
  await expect
    .poll(async () => (await deckFieldIds()).length, { timeout: 15000 })
    .toBe(2);
  const afterRow = await deckFieldIds();
  expect(new Set(afterRow).size).toBe(2);
  expect(afterRow).toContain("q1");
  const rowCopyField = (await sheets())[0].fields.find(
    (f: { id: string }) => f.id !== "q1",
  );
  expect(rowCopyField.label).toBe("感想（コピー）");

  // Page duplication (of the row copy): open the copied row first so
  // its page buttons exist, then duplicate its page — a third field.
  await page
    .getByRole("button", { name: "2段目の横のページをひらく" })
    .click();
  await page.locator(".row-page").first().click({ button: "right" });
  const pageMenu = page.getByRole("menu", {
    name: "ページの操作",
    exact: true,
  });
  await expect(pageMenu).toBeVisible();
  await pageMenu
    .getByRole("menuitem", { name: "このページを複製", exact: true })
    .click();
  await expect
    .poll(async () => (await sheets())[0].fields.length, { timeout: 15000 })
    .toBe(3);
  await expect
    .poll(async () => (await deckFieldIds()).length, { timeout: 15000 })
    .toBe(3);
  expect(new Set(await deckFieldIds()).size).toBe(3);
});
