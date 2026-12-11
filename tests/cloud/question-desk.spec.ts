import { test, expect } from "@playwright/test";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";

// Stage 3+4 (plan A): the unified question viewer in 回答・集計
// aggregates surveys and worksheet fields with the same numbers,
// and 設問を作る creates into either existing system.
test("question desk: unified aggregate/person views and unified creation", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-question-desk`),
    guestName = `${info.project.name}-question-desk-guest`,
    headers = { Origin: scopeOrigin };
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers,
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
  // A worksheet with a choice field and a text field, plus a survey.
  const made = await page.request.post(`/api/decks/${id}/worksheets`, {
    headers,
    data: {
      title: "ふりかえり",
      description: "",
      fields: [
        {
          id: "season",
          label: "好きな季節",
          kind: "single",
          options: ["春", "夏"],
          placeholder: "",
          section: "",
          wide: true,
        },
        {
          id: "impression",
          label: "感想",
          kind: "text",
          options: [],
          placeholder: "",
          section: "",
          wide: true,
        },
      ],
    },
  });
  expect(made.status()).toBe(200);
  const sheet = (await made.json()).worksheets[0];
  // The server may assign its own field ids; read the stored ones.
  const storedSheet = (
    await (
      await page.request.get(`/api/decks/${id}/worksheets`, { headers })
    ).json()
  ).worksheets.find((s: any) => s.id === sheet.id);
  const seasonField = storedSheet.fields.find(
    (f: any) => f.label === "好きな季節",
  );
  const impressionField = storedSheet.fields.find(
    (f: any) => f.label === "感想",
  );
  expect(
    (
      await page.request.post(
        `/api/decks/${id}/worksheets/${sheet.id}/status`,
        { headers, data: { status: "open" } },
      )
    ).status(),
  ).toBe(200);
  const surveyMade = await page.request.post(`/api/decks/${id}/surveys`, {
    headers,
    data: { kind: "single", question: "好きな色", options: ["赤", "青"] },
  });
  expect(surveyMade.status()).toBe(200);
  const survey = (await surveyMade.json()).surveys[0];
  expect(
    (
      await page.request.post(`/api/decks/${id}/surveys/${survey.id}/status`, {
        headers,
        data: { status: "open" },
      })
    ).status(),
  ).toBe(200);

  const guestContext = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await guestContext.newPage();
  try {
    await scopeLogin(guest, guestName);
    expect(
      (
        await guest.request.post(
          `/api/decks/${id}/worksheets/${sheet.id}/answer`,
          {
            headers,
            data: {
              values: { [seasonField.id]: [0], [impressionField.id]: "とても楽しかった" },
              patch: true,
            },
          },
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await guest.request.post(`/api/decks/${id}/surveys/${survey.id}/answer`, {
          headers,
          data: { choices: [1], text: "" },
        })
      ).status(),
    ).toBe(200);

    // --- Stage 3: the unified viewer ---
    const panel = page.locator(".activity-panel");
    await page.getByRole("button", { name: "フォーム", exact: true }).click();
    await expect(panel).toBeVisible({ timeout: 20_000 });
    await panel.getByRole("tab", { name: "回答・集計", exact: true }).click();
    await panel.getByRole("tab", { name: "集計・一人ずつ", exact: true }).click();
    const picker = panel.getByLabel("設問を選ぶ");
    // Worksheet choice field: aggregate bars reuse the server summary.
    await picker.selectOption(`field:${sheet.id}:${seasonField.id}`);
    await expect(panel.getByText("1人が回答")).toBeVisible({
      timeout: 20_000,
    });
    await expect(panel.locator(".survey-result").first()).toContainText(
      "1件 (100%)",
    );
    // Survey question: the same numbers as the survey's own results.
    await picker.selectOption(`survey:${survey.id}`);
    await expect(panel.locator(".survey-result").nth(1)).toContainText(
      "1件 (100%)",
    );
    // Per-person view shows the name; the toggle hides it.
    await panel.getByRole("button", { name: "一人ずつ", exact: true }).click();
    await expect(panel.getByText(guestName)).toBeVisible();
    await panel.getByLabel(/名前を表示する/).uncheck();
    await expect(panel.getByText(guestName)).toHaveCount(0);
    await expect(panel.getByText("回答者1")).toBeVisible();
    // Text answers aggregate anonymously.
    await panel.getByRole("button", { name: "集計", exact: true }).click();
    await picker.selectOption(`field:${sheet.id}:${impressionField.id}`);
    await expect(panel.getByText("とても楽しかった")).toBeVisible();
    await expect(panel.getByText(guestName)).toHaveCount(0);

    // --- Stage 4 plan A: one creation doorway, two systems behind it ---
    await panel.getByRole("tab", { name: "作成・編集", exact: true }).click();
    await panel.getByRole("tab", { name: "設問を作る", exact: true }).click();
    const createPane = panel.locator(".question-create");
    await expect(
      createPane.getByText("作品のバックアップには含まれません"),
    ).toBeVisible();
    await createPane.getByLabel("質問").fill("新しいアンケート設問");
    await createPane.getByLabel("選択肢1").fill("はい");
    await createPane.getByLabel("選択肢2").fill("いいえ");
    await panel
      .getByRole("button", { name: "アンケートを作成", exact: true })
      .click();
    await expect(
      panel.getByText(/アンケートを下書きで作成しました/),
    ).toBeVisible({ timeout: 20_000 });
    const surveysNow = (
      await (
        await page.request.get(`/api/decks/${id}/surveys`, { headers })
      ).json()
    ).surveys;
    expect(
      surveysNow.some((s: any) => s.question === "新しいアンケート設問"),
    ).toBe(true);
    // Now as a response field in the existing sheet.
    await createPane.getByLabel("回答欄として作る").check();
    await expect(createPane.getByText("作品のバックアップに含まれます")).toBeVisible();
    await createPane.getByLabel("回答形式").selectOption("text");
    await createPane.getByLabel("質問").fill("新しい回答欄");
    await createPane.getByLabel("入れるワークシート").selectOption(sheet.id);
    await panel
      .getByRole("button", { name: "回答欄を作成", exact: true })
      .click();
    await expect(panel.getByText(/回答欄を追加しました/)).toBeVisible({
      timeout: 20_000,
    });
    const sheetsNow = (
      await (
        await page.request.get(`/api/decks/${id}/worksheets`, { headers })
      ).json()
    ).worksheets;
    expect(
      sheetsNow
        .find((s: any) => s.id === sheet.id)
        .fields.some((f: any) => f.label === "新しい回答欄"),
    ).toBe(true);
  } finally {
    await guestContext.close();
  }
});
