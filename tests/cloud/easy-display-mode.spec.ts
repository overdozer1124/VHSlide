import { test, expect, type Page } from "@playwright/test";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";

// 0.207.0: the host picks the students' wording mode per work in the
// lesson console. The guest's screens switch live; the host's own
// screens keep the normal wording.
async function setMode(host: Page, mode: "normal" | "easy") {
  await host
    .getByRole("button", { name: "授業コンソール", exact: true })
    .click();
  await host.getByLabel("表示モード", { exact: true }).selectOption(mode);
  await host.getByRole("button", { name: "閉じる", exact: true }).click();
}

async function checkFormPanel(
  guest: Page,
  words: {
    button: string;
    work: string;
    gallery: string;
    worksheetPurpose: string;
    galleryPurpose: string;
  },
) {
  await guest
    .getByRole("button", { name: words.button, exact: true })
    .click();
  const panel = guest.locator(".activity-panel");
  await expect(panel).toBeVisible({ timeout: 20_000 });
  await panel.getByRole("tab", { name: words.work, exact: true }).click();
  await expect(
    panel.getByRole("tab", { name: words.work, exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByText(words.worksheetPurpose)).toBeVisible();
  await panel.getByRole("tab", { name: words.gallery, exact: true }).click();
  await expect(panel.getByText(words.galleryPurpose)).toBeVisible({
    timeout: 20_000,
  });
  await guest.keyboard.press("Escape");
  await expect(panel).toBeHidden();
}

async function checkCloudPanel(
  guest: Page,
  words: { library: string; tab: RegExp; back: string },
) {
  await guest.getByRole("button", { name: "クラウド", exact: true }).click();
  await expect(guest.getByRole("tab", { name: words.tab })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    guest.getByRole("heading", { name: words.library, exact: true }),
  ).toBeVisible();
  await expect(
    guest.getByRole("button", { name: words.back, exact: true }),
  ).toBeVisible();
  await guest
    .getByRole("button", { name: "クラウドの作品を閉じる", exact: true })
    .click();
}

const normalWords = {
  button: "フォーム",
  work: "取り組む",
  gallery: "みんなの回答",
  worksheetPurpose:
    "先生のワークシートに答える場所です。自分の回答の確認もできます。",
  galleryPurpose: "先生が共有した、みんなの回答スライドを見る場所です。",
};
const easyWords = {
  button: "とりくむ もの",
  work: "とりくむ",
  gallery: "みんなの こたえ",
  worksheetPurpose:
    "先生の ワークシートに こたえる ところです。じぶんの こたえも 見られます。",
  galleryPurpose:
    "先生が 見せている、みんなの こたえの スライドを 見る ところです。",
};

test("the host switches the students' wording between normal and easy", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-easy-host`),
    guestName = `${info.project.name}-easy-guest`;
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
  const guestContext = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await guestContext.newPage();
  try {
    await scopeLogin(guest, guestName);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".thumbnail").first()).toBeVisible({
      timeout: 20_000,
    });
    // A work starts in the environment default: normal.
    await page
      .getByRole("button", { name: "授業コンソール", exact: true })
      .click();
    await expect(page.getByLabel("表示モード", { exact: true })).toHaveValue(
      "normal",
    );
    await page.getByRole("button", { name: "閉じる", exact: true }).click();
    await checkFormPanel(guest, normalWords);
    await checkCloudPanel(guest, {
      library: "保存した作品・参加した作品",
      tab: /^作品一覧/,
      back: "端末の作品へ戻る",
    });

    await setMode(page, "easy");
    // Answering, viewing and joining words switch on the guest's screen.
    await expect(
      guest.getByRole("button", { name: easyWords.button, exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await checkFormPanel(guest, easyWords);
    await checkCloudPanel(guest, {
      library: "ほぞんした さくひん・さんかした さくひん",
      tab: /^さくひんの いちらん/,
      back: "このタブレットの さくひんへ もどる",
    });
    // The host's own screen keeps the normal wording.
    await expect(
      page.getByRole("button", { name: "フォーム", exact: true }),
    ).toBeVisible();
    // The setting is saved with the work: a reload keeps it.
    await guest.reload();
    await expect(
      guest.getByRole("button", { name: easyWords.button, exact: true }),
    ).toBeVisible({ timeout: 20_000 });

    await setMode(page, "normal");
    await expect(
      guest.getByRole("button", { name: normalWords.button, exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await checkFormPanel(guest, normalWords);
  } finally {
    await guestContext.close();
  }
});

// 0.210.0: with "easy" chosen, the host can opt in to the students'
// wording on their own screen ("先生の画面も生徒に合わせる"). Off (the
// default) keeps the host on the normal wording.
async function setTeacherFollows(host: Page, on: boolean) {
  await host
    .getByRole("button", { name: "授業コンソール", exact: true })
    .click();
  const box = host.getByLabel("先生の画面も生徒に合わせる", { exact: true });
  await expect(box).toBeVisible();
  if (on) await box.check();
  else await box.uncheck();
  await host.getByRole("button", { name: "閉じる", exact: true }).click();
}

async function checkHostFormPanel(
  host: Page,
  words: { button: string; galleryTitle: string },
) {
  await host
    .getByRole("button", { name: words.button, exact: true })
    .click();
  const panel = host.locator(".activity-panel");
  await expect(panel).toBeVisible({ timeout: 20_000 });
  // The host's own panel title and group names stay teacher wording.
  await expect(
    panel.getByRole("heading", { name: "フォーム管理", exact: true }),
  ).toBeVisible();
  // The panel remembers the last tab: pick the share group and the
  // answer-slide entry explicitly every time.
  await panel.getByRole("tab", { name: "共有・提示", exact: true }).click();
  await panel.getByRole("tab", { name: "回答スライド", exact: true }).click();
  await expect(
    panel.getByRole("heading", { name: words.galleryTitle, exact: true }),
  ).toBeVisible({ timeout: 20_000 });
  await host.keyboard.press("Escape");
  await expect(panel).toBeHidden();
}

test("the host can make their own screen follow the easy wording", async ({
  page,
}, info) => {
  await scopeFixture(page, `${info.project.name}-easy-follow`);
  const normalHost = {
      button: "フォーム",
      galleryTitle: "スライドで回答を共有",
    },
    easyHost = {
      button: "とりくむ もの",
      galleryTitle: "こたえを スライドで みんなに 見せる",
    };
  // In "normal" the option is not offered at all.
  await page
    .getByRole("button", { name: "授業コンソール", exact: true })
    .click();
  await expect(
    page.getByLabel("先生の画面も生徒に合わせる", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "閉じる", exact: true }).click();

  await setMode(page, "easy");
  // Default off: the host keeps the normal wording.
  await page
    .getByRole("button", { name: "授業コンソール", exact: true })
    .click();
  await expect(
    page.getByLabel("先生の画面も生徒に合わせる", { exact: true }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
  await checkHostFormPanel(page, normalHost);

  await setTeacherFollows(page, true);
  await expect(
    page.getByRole("button", { name: easyHost.button, exact: true }),
  ).toBeVisible({ timeout: 20_000 });
  await checkHostFormPanel(page, easyHost);
  // Saved with the work: a reload keeps it.
  await page.reload();
  await expect(
    page.getByRole("button", { name: easyHost.button, exact: true }),
  ).toBeVisible({ timeout: 20_000 });

  await setTeacherFollows(page, false);
  await expect(
    page.getByRole("button", { name: normalHost.button, exact: true }),
  ).toBeVisible({ timeout: 20_000 });
  await checkHostFormPanel(page, normalHost);

  // Back to "normal" with the option on: the host stays normal too.
  await setTeacherFollows(page, true);
  await setMode(page, "normal");
  await expect(
    page.getByRole("button", { name: normalHost.button, exact: true }),
  ).toBeVisible({ timeout: 20_000 });
});
