import { test, expect, type Locator, type Page } from "@playwright/test";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";

// Regression tests for the five display fixes shipped in 1.2.0. Set
// EVIDENCE_DIR to also keep a screenshot of each checked screen.
const headers = { Origin: scopeOrigin };
const evidence = async (page: Page, name: string) => {
  if (process.env.EVIDENCE_DIR)
    await page.screenshot({ path: `${process.env.EVIDENCE_DIR}/${name}.png` });
};

/** WCAG contrast between an element's text and its nearest solid background. */
const contrast = (locator: Locator) =>
  locator.evaluate((el) => {
    const context = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    })!;
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const luminance = (color: number[]) => {
      const [r, g, b] = color.slice(0, 3).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let node: Element | null = el;
    while (node && rgba(getComputedStyle(node).backgroundColor)[3] < 255)
      node = node.parentElement;
    const back = luminance(
      node ? rgba(getComputedStyle(node).backgroundColor) : [255, 255, 255],
    );
    const text = luminance(rgba(getComputedStyle(el).color));
    return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
  });

async function addGuest(page: Page, id: string, name: string, mode: string) {
  const result = await page.request.post(`/api/decks/${id}/recipients`, {
    headers,
    data: {
      recipients: [
        {
          email: `${name}@example.test`,
          access: { mode, comment: false, rows: [], columns: [], slides: [] },
        },
      ],
    },
  });
  expect(result.status()).toBe(200);
}

test("the lesson spec dialog opens in the middle of the screen", async ({
  page,
}, info) => {
  await scopeLogin(page, `${info.project.name}-fix-spec`);
  await page.goto("/");
  await expect(page.locator(".thumbnail").first()).toBeVisible();
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByText("教材スペックから作る", { exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "教材スペックから作る" });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  const size = page.viewportSize()!;
  const box = (await dialog.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThan(12);
  expect(Math.abs(box.y + box.height / 2 - size.height / 2)).toBeLessThan(12);
  await evidence(page, `1-lesson-spec-dialog-${info.project.name}`);

  // Dialogs that add .crop-backdrop keep that class's own look.
  const both = await page.evaluate(() => {
    const read = (className: string) => {
      const el = document.createElement("div");
      el.className = className;
      document.body.append(el);
      const s = getComputedStyle(el);
      const values = [
        ...[s.position, s.inset, s.zIndex, s.display, s.placeItems],
        ...[s.padding, s.backgroundColor, s.overflow],
      ];
      el.remove();
      return values;
    };
    return [read("modal-backdrop crop-backdrop"), read("crop-backdrop")];
  });
  expect(both[0]).toEqual(both[1]);

  // On a short screen the dialog scrolls to its last button.
  await page.setViewportSize({ width: size.width, height: 300 });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(
    true,
  );
  await dialog.getByRole("textbox").fill("{}");
  const convert = dialog.getByRole("button", { name: "教材に変換する" });
  await convert.scrollIntoViewIfNeeded();
  await expect(convert).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(size);
  await convert.click();
  await expect(dialog.getByText("取り込めませんでした")).toBeVisible();
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(dialog).toBeHidden();
});

test("per-person results show text as text and drawings as images", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-fix-person`);
  const guestName = `${info.project.name}-fix-person-guest`;
  await addGuest(page, id, guestName, "all");
  const field = (fieldId: string, label: string, kind: string) => ({
    ...{ id: fieldId, label, kind, options: [], placeholder: "" },
    ...{ section: "", wide: true },
  });
  const made = await page.request.post(`/api/decks/${id}/worksheets`, {
    headers,
    data: {
      title: "ふりかえり",
      description: "",
      fields: [
        field("impression", "感想", "text"),
        field("sketch", "スケッチ", "drawing"),
      ],
    },
  });
  expect(made.status()).toBe(200);
  const sheet = (await made.json()).worksheets[0];
  const fieldId = (label: string) =>
    sheet.fields.find((f: { label: string }) => f.label === label).id;
  await page.request.post(`/api/decks/${id}/worksheets/${sheet.id}/status`, {
    headers,
    data: { status: "open" },
  });
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#eef3e9";
    context.fillRect(0, 0, 160, 90);
    context.fillStyle = "#315d4e";
    context.fillRect(40, 25, 80, 40);
    return canvas.toDataURL("image/jpeg");
  });
  const context = await browser.newContext({ baseURL: scopeOrigin });
  try {
    const guest = await context.newPage();
    await scopeLogin(guest, guestName);
    const answered = await guest.request.post(
      `/api/decks/${id}/worksheets/${sheet.id}/answer`,
      {
        headers,
        data: {
          values: {
            [fieldId("感想")]: "とても楽しかった",
            [fieldId("スケッチ")]: jpeg,
          },
          patch: true,
        },
      },
    );
    expect(answered.status()).toBe(200);
  } finally {
    await context.close();
  }

  const panel = page.locator(".activity-panel");
  await page.getByRole("button", { name: "フォーム", exact: true }).click();
  await panel.getByRole("tab", { name: "回答・集計", exact: true }).click();
  await panel.getByRole("tab", { name: "集計・一人ずつ", exact: true }).click();
  const picker = panel.getByLabel("設問を選ぶ");
  await picker.selectOption(`field:${sheet.id}:${fieldId("感想")}`);
  await panel.getByRole("button", { name: "一人ずつ", exact: true }).click();
  const list = panel.locator(".question-person-list");
  await expect(list).toContainText("とても楽しかった", { timeout: 20_000 });
  await expect(list.locator("img, .question-drawing-tile")).toHaveCount(0);
  await evidence(page, `2-person-text-${info.project.name}`);

  await picker.selectOption(`field:${sheet.id}:${fieldId("スケッチ")}`);
  await expect(list.locator("img")).toBeVisible();
  await expect
    .poll(() =>
      list.locator("img").evaluate((e) => (e as HTMLImageElement).naturalWidth),
    )
    .toBe(160);
  await evidence(page, `2-person-drawing-${info.project.name}`);
});

test("console numbering, the shown student slide, and the read-only viewer", async ({
  page,
  browser,
}, info) => {
  test.skip(
    info.project.name.includes("touch"),
    "touch viewport taps differ on the fixture deck",
  );
  test.setTimeout(240_000);
  const id = await scopeFixture(page, `${info.project.name}-fix-show`);
  const guestName = `${info.project.name}-fix-show-guest`;
  await addGuest(page, id, guestName, "none");

  // --- The console numbers pages row first, like the editor ---
  await page.locator(".slide-card").nth(3).click();
  await expect(page.locator(".canvas-page-position")).toContainText("2.1");
  await evidence(page, "4-editor-position");
  await page.getByRole("button", { name: "授業コンソール" }).click();
  const consoleView = page.getByRole("region", { name: "授業コンソール" });
  // The rail opens showing answered slides only; list every slide.
  const answeredOnly = consoleView.getByRole("button", {
    name: "回答があるスライドだけ",
  });
  await expect(answeredOnly).toHaveAttribute("aria-pressed", "true");
  await answeredOnly.click();
  const row = consoleView.getByRole("button", { name: /^2行目/ });
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await expect(
    consoleView.locator(".console-thumb-label > span:first-child"),
  ).toHaveText(["2.1 ページ2.1", "2.2 ページ2.2", "2.3 ページ2.3"]);
  await evidence(page, "4-console-numbers");

  // --- A student's slide, set up over the API ---
  const book = await (
    await page.request.get(`/api/decks/${id}/edit-slides`, { headers })
  ).json();
  expect(book.editSlides).toEqual([]);
  const slide = {
    ...{ id: "p00", title: "ページ1.1", x: 0, y: 0, background: "#ffffff" },
    elements: [
      {
        ...{ id: "text-0", type: "text", x: 70, y: 120, w: 750, h: 150 },
        ...{ text: "生徒のスライド", fontSize: 64, color: "#173d38" },
      },
    ],
  };
  const created = await page.request.post(`/api/decks/${id}/edit-slides`, {
    headers,
    data: { source: "p00", slide },
  });
  expect(created.status()).toBe(200);
  const defId = (await created.json()).editSlides[0].id as string;
  const setStatus = (status: string) =>
    page.request.post(`/api/decks/${id}/edit-slides/${defId}/status`, {
      headers,
      data: { status },
    });
  await setStatus("open");
  const context = await browser.newContext({
    baseURL: scopeOrigin,
    viewport: { width: 1920, height: 1080 },
  });
  try {
    const student = await context.newPage();
    await scopeLogin(student, guestName);
    const mine = await (
      await student.request.get(`/api/decks/${id}/edit-slides`, { headers })
    ).json();
    const answer = await student.request.post(
      `/api/decks/${id}/edit-slides/${defId}/answer`,
      { headers, data: { slide: mine.editSlides[0].base, baseUpdated: 0 } },
    );
    expect(answer.status()).toBe(200);
    await setStatus("closed");
    await student.goto(`/?room=${id}`);

    // --- 集合で見せる fills the student's screen ---
    await page.goto(`/?room=${id}`);
    await page.getByRole("button", { name: "授業コンソール" }).click();
    await consoleView.getByRole("tab", { name: "生徒のスライド" }).click();
    await consoleView
      .locator(".console-edit-card")
      .first()
      .click({ timeout: 20_000 });
    const dialog = page.locator(".console-edit-large");
    // The close button is white; its icon must not be white too.
    const closeLarge = dialog.getByRole("button", { name: "閉じる" });
    await expect(dialog.locator("header h3")).toBeVisible();
    await evidence(page, "5-console-large");
    expect(await contrast(closeLarge)).toBeGreaterThan(4.5);
    const shown = student.locator(".host-follow-overlay .slide-canvas");
    const widthShare = async () =>
      ((await shown.boundingBox())?.width ?? 0) / 1920;
    for (const names of [false, true]) {
      await dialog.getByLabel("名前を出す").setChecked(names);
      await dialog.getByRole("button", { name: "集合で見せる" }).click();
      await expect(shown).toBeVisible({ timeout: 30_000 });
      await expect.poll(widthShare).toBeGreaterThan(0.8);
      const caption = student.locator(".host-follow-page > p");
      if (names) await expect(caption).toContainText(guestName);
      else await expect(caption).toHaveCount(0);
      await evidence(student, `3-show-${names ? "named" : "unnamed"}`);
      await dialog.getByRole("button", { name: "見せるのをやめる" }).click();
      await expect(shown).toBeHidden({ timeout: 30_000 });
    }

    // --- The read-only viewer's heading and button are readable ---
    const view = student.getByRole("button", { name: "自分のスライドを見る" });
    await student.goto(`/?room=${id}`);
    await student.locator(".slide-card").first().click({ timeout: 20_000 });
    await view.click({ timeout: 20_000 });
    const viewer = student.locator(".edit-slide-viewer");
    const close = viewer.getByRole("button", { name: "閉じる" });
    await expect(viewer.locator("header strong")).toBeVisible();
    await evidence(student, "5-viewer");
    expect(await contrast(viewer.locator("header strong"))).toBeGreaterThan(
      4.5,
    );
    expect(await contrast(close)).toBeGreaterThan(4.5);
    await close.click();
    await expect(viewer).toBeHidden();

    // --- The controls under the enlarged slide sit on solid panels ---
    const share = dialog.locator(".console-edit-share");
    const feedback = dialog.locator(".console-edit-feedback");
    const comment = feedback.getByLabel("フィードバックのコメント");
    const send = feedback.getByRole("button", { name: "送る" });
    await comment.fill("お店の人のようすがよく分かります。");
    await send.click();
    await expect(feedback.locator(".console-edit-feedback-row")).toBeVisible();
    await comment.fill(
      "お店の人のようすがよく分かります。おすすめのパンも書いてみましょう。",
    );
    await feedback.getByLabel("スタンプ").selectOption("もう一歩");
    await feedback.getByRole("checkbox").check();
    for (const panel of [share, feedback]) {
      await expect(panel).toHaveCSS("background-color", "rgb(255, 255, 255)");
      expect(await contrast(panel.locator("h4"))).toBeGreaterThan(4.5);
      expect(await contrast(panel.locator("label").first())).toBeGreaterThan(
        4.5,
      );
    }
    for (const field of [comment, feedback.getByLabel("スタンプ")]) {
      await expect(field).toHaveCSS("border-top-width", "1px");
      expect(await contrast(field)).toBeGreaterThan(4.5);
    }
    await evidence(page, `6-console-panels-${info.project.name}`);

    // On a short screen everything can still be reached by scrolling.
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width, height: 600 });
    await closeLarge.scrollIntoViewIfNeeded();
    await expect(closeLarge).toBeInViewport({ ratio: 1 });
    await evidence(page, `6-console-short-top-${info.project.name}`);
    await send.scrollIntoViewIfNeeded();
    await expect(send).toBeInViewport({ ratio: 1 });
    await evidence(page, `6-console-short-bottom-${info.project.name}`);
    await page.setViewportSize(size);
  } finally {
    await context.close();
  }
});
