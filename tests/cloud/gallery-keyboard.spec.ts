import { test, expect } from "@playwright/test";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { blank } from "../../src/model";

// Keyboard reading in the shared response workspace
// (ResponseGalleryView): with a student's answer open, ↑/↓ steps
// through the rail on the left and ←/→ steps through the other
// arrangement — the same student's other slides in "by slide" mode,
// the neighbouring students in "by author" mode.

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

test("arrow keys move through students and slides", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "cloud-desktop", "one layout is enough");
  test.setTimeout(240_000);
  const prefix = `${info.project.name}-galkeys`;
  const nameA = `${prefix}-student-a`;
  const nameB = `${prefix}-student-b`;
  const contextA = await browser.newContext(info.project.use);
  const studentA = await contextA.newPage();
  const contextB = await browser.newContext(info.project.use);
  const studentB = await contextB.newPage();
  try {
    await signIn(page, `${prefix}-host`);
    await signIn(studentA, nameA);
    await signIn(studentB, nameB);
    const created = await page.request.post("/api/decks", {
      headers,
      data: { version: 1, title: "キー操作", slides: [blank(0, 0)] },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    await join(page, studentA, id);
    await join(page, studentB, id);

    // One worksheet per slide, so each student's text differs per slide.
    const sheets: { id: string; field: Record<string, unknown> }[] = [];
    for (const n of [1, 2]) {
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
        data: { title: `記録${n}`, description: "", fields: [field] },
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
      sheets.push({ id: sheet.id as string, field });
    }
    const answer = async (who: Page, sheetId: string, text: string) =>
      expect(
        (
          await who.request.post(
            `/api/decks/${id}/worksheets/${sheetId}/answer`,
            { headers, data: { values: { memo: text }, patch: true } },
          )
        ).status(),
      ).toBe(200);
    await answer(studentA, sheets[0].id, "A-1の文");
    await answer(studentA, sheets[1].id, "A-2の文");
    await answer(studentB, sheets[0].id, "B-1の文");
    await answer(studentB, sheets[1].id, "B-2の文");

    // Publish both slides with names shown.
    for (const n of [1, 2]) {
      const slide = blank(0, 0);
      slide.id = `key-slide-${n}`;
      slide.title = `スライド${n}`;
      slide.elements = [
        {
          id: `el-${n}`,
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
            worksheetId: sheets[n - 1].id,
            field: sheets[n - 1].field,
            showLabel: true,
          },
        },
      ];
      expect(
        (
          await page.request.post(`/api/decks/${id}/gallery/publish`, {
            headers,
            data: {
              slide,
              append: true,
              participants: null,
              names: true,
              live: false,
            },
          })
        ).status(),
      ).toBe(200);
    }

    // Student A opens the shared workspace from the map.
    await studentA.goto(`/?room=${id}`);
    await studentA
      .getByRole("button", { name: "共有された回答スライド", exact: true })
      .click({ timeout: 30_000 });
    const workspace = studentA.getByRole("dialog", {
      name: "共有された回答スライド",
    });
    await expect(workspace).toBeVisible();
    const detail = workspace.locator(".response-workspace-detail");
    const heading = detail.locator("h2");

    // "By slide": open A's card on slide 1.
    await workspace
      .getByRole("button", { name: `${nameA}の回答を閲覧` })
      .first()
      .click();
    await expect(heading).toHaveText(nameA);
    await expect(detail).toContainText("A-1の文");
    // ↓ steps through the rail: the other student on this slide.
    await studentA.keyboard.press("ArrowDown");
    await expect(heading).toHaveText(nameB);
    await expect(detail).toContainText("B-1の文");
    // ↓ at the end stays.
    await studentA.keyboard.press("ArrowDown");
    await expect(heading).toHaveText(nameB);
    // ↑ goes back.
    await studentA.keyboard.press("ArrowUp");
    await expect(heading).toHaveText(nameA);
    await expect(detail).toContainText("A-1の文");
    // → keeps the student and moves to their card on the next slide.
    await studentA.keyboard.press("ArrowRight");
    await expect(heading).toHaveText(nameA);
    await expect(detail).toContainText("A-2の文");
    // ← returns.
    await studentA.keyboard.press("ArrowLeft");
    await expect(detail).toContainText("A-1の文");

    // Back to the list and switch to "by author".
    await workspace
      .getByRole("button", { name: "回答一覧へ", exact: true })
      .click();
    await workspace
      .getByRole("button", { name: "作成者ごと", exact: true })
      .click();
    await workspace
      .getByRole("button", { name: `${nameA}の回答を閲覧` })
      .first()
      .click();
    await expect(heading).toHaveText(nameA);
    await expect(detail).toContainText("A-1の文");
    // ↓ steps through the rail: this student's other slide.
    await studentA.keyboard.press("ArrowDown");
    await expect(detail).toContainText("A-2の文");
    await studentA.keyboard.press("ArrowUp");
    await expect(detail).toContainText("A-1の文");
    // → moves to the next student, on the same slide.
    await studentA.keyboard.press("ArrowRight");
    await expect(heading).toHaveText(nameB);
    await expect(detail).toContainText("B-1の文");
    // ← returns to A.
    await studentA.keyboard.press("ArrowLeft");
    await expect(heading).toHaveText(nameA);
    await expect(detail).toContainText("A-1の文");
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
