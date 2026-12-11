import { test, expect } from "@playwright/test";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";

// The user-form panel is grouped by intent: the host gets
// 作成・編集 / 回答・集計 / 共有・提示 and participants get
// 取り組む / みんなの回答, with the existing per-kind screens as
// sub-entries inside each group.
test("form panel groups: host has three intent groups, guests have two", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-form-tabs`),
    guestName = `${info.project.name}-form-tabs-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
        data: {
          recipients: [
            {
              email: `${guestName}@example.test`,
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
  const panel = page.locator(".activity-panel");
  await page.getByRole("button", { name: "フォーム", exact: true }).click();
  await expect(panel).toBeVisible({ timeout: 20_000 });
  // The host starts on 作成・編集 with every creation screen as a
  // sub-entry, and the console button is available.
  await expect(
    panel.getByRole("tab", { name: "作成・編集", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  for (const label of [
    "回答欄を追加",
    "アンケート",
    "思考ツール",
    "前の回答",
    "アプリ",
    "生徒の編集用",
    "ワークシート",
  ])
    await expect(
      panel.getByRole("tab", { name: label, exact: true }),
    ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "授業コンソールを開く" }),
  ).toBeVisible();
  // 回答・集計 narrows the sub-entries to the viewing screens.
  await panel.getByRole("tab", { name: "回答・集計", exact: true }).click();
  await expect(
    panel.getByRole("tab", { name: "ワークシート", exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("tab", { name: "回答欄を追加", exact: true }),
  ).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: "授業コンソールを開く" }),
  ).toBeVisible();
  // 共有・提示 adds the answer-slide sharing screen.
  await panel.getByRole("tab", { name: "共有・提示", exact: true }).click();
  await panel.getByRole("tab", { name: "回答スライド", exact: true }).click();
  await expect(panel.getByText("スライドで回答を共有")).toBeVisible({
    timeout: 20_000,
  });
  await page.keyboard.press("Escape");

  const guestContext = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await guestContext.newPage();
  try {
    await scopeLogin(guest, guestName);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".thumbnail").first()).toBeVisible({
      timeout: 20_000,
    });
    const gPanel = guest.locator(".activity-panel");
    await guest
      .getByRole("button", { name: "フォーム", exact: true })
      .click();
    await expect(gPanel).toBeVisible({ timeout: 20_000 });
    await expect(
      gPanel.getByRole("tab", { name: "取り組む", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      gPanel.getByRole("tab", { name: "みんなの回答", exact: true }),
    ).toBeVisible();
    // The survey sub-entry carries the aggregation anonymity note.
    await expect(
      gPanel.getByRole("tab", { name: /アンケート/ }),
    ).toContainText("集計では名前は出ません");
    await gPanel
      .getByRole("tab", { name: "みんなの回答", exact: true })
      .click();
    await expect(
      gPanel.getByText("先生が共有した、みんなの回答スライドを見る場所です。"),
    ).toBeVisible({ timeout: 20_000 });
  } finally {
    await guestContext.close();
  }
});
