import { test, expect, type Page } from "@playwright/test";
import { createLessonPackage } from "../../src/lessonEngine";
import type { LessonSpec } from "../../src/lessonEngine";

const origin = "http://127.0.0.1:3187";

async function login(page: Page, name: string) {
  await page.route("https://accounts.google.com/**", (r) => r.abort());
  const credential =
    process.env.VHSLIDE_TEST_BACKEND === "cloudflare"
      ? await (await page.request.get(`/__test/token?name=${name}`)).text()
      : name;
  expect(
    (
      await page.request.post("/api/auth/google", {
        headers: { Origin: origin },
        data: { credential },
      })
    ).status(),
  ).toBe(200);
}

const baseSpec: LessonSpec = {
  format: "vhslide-lessonspec",
  specVersion: 1,
  title: "取り込みテスト教材",
  worksheet: {
    title: "取り込みテストのワークシート",
    fields: [{ id: "q1", label: "考えを書こう" }],
  },
  slides: [
    {
      title: "学習課題",
      at: [0, 0],
      blocks: [
        { type: "title", text: "取り込みテスト" },
        { type: "question", field: "q1", prompt: "考えを書こう" },
      ],
    },
    { title: "まとめ", at: [0, 1], blocks: [{ type: "worksheet" }] },
  ],
};

async function openViaFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  // Wait until the initial workbook has settled; opening a file
  // while the app is still loading trips the changed-workbook guard.
  await expect(
    page.getByRole("button", { name: "ファイル", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".thumbnail").first()).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

test("lesson import: a spec file with a frame goes through the review dialog", async ({
  page,
}, info) => {
  await login(page, `${info.project.name}-lesson-frame`);
  await page.goto("/");
  const spec: LessonSpec = {
    ...baseSpec,
    slides: [
      baseSpec.slides[0],
      {
        title: "実験の様子",
        at: [0, 1],
        blocks: [
          {
            type: "image",
            note: "実験の写真",
            source: "教科書p.10 図1",
            fileName: "experiment.png",
          },
        ],
      },
      { ...baseSpec.slides[1], at: [0, 2] as [number, number] },
    ],
  };
  await openViaFile(page, {
    name: "lesson.spec.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(spec)),
  });
  const dialog = page.getByRole("dialog", { name: "教材スペックから作る" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("画像の枠が1件あります")).toBeVisible();
  await expect(dialog.getByText("教科書p.10 図1")).toBeVisible();
  await dialog.getByRole("button", { name: "この教材を開く" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("textbox", { name: "作品のタイトル" }),
  ).toHaveValue("取り込みテスト教材");
});

test("lesson import: a lesson package opens directly as a rebuilt deck", async ({
  page,
}, info) => {
  await login(page, `${info.project.name}-lesson-package`);
  await page.goto("/");
  const zip = await createLessonPackage(baseSpec, new Map());
  await openViaFile(page, {
    name: "lesson.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zip),
  });
  await expect(
    page.getByRole("textbox", { name: "作品のタイトル" }),
  ).toHaveValue("取り込みテスト教材");
  await expect(
    page.getByRole("dialog", { name: "教材スペックから作る" }),
  ).toBeHidden();
});

test("lesson import: a foreign plan format gets the spec error view with a fix request", async ({
  page,
}, info) => {
  await login(page, `${info.project.name}-lesson-paste`);
  await page.goto("/");
  await expect(page.locator(".thumbnail").first()).toBeVisible();
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page
    .getByRole("menuitem", { name: /^教材スペックから作る/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "教材スペックから作る" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel(/LessonSpec（JSON）を貼り付け/)
    .fill(
      JSON.stringify({
        meta: { title: "他のAIの指導案" },
        lessons: [{ title: "第1時" }],
      }),
    );
  await dialog.getByRole("button", { name: "教材に変換する" }).click();
  await expect(
    dialog.getByText(/LessonSpecの目印/),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "AIへの修正依頼をコピー" }),
  ).toBeVisible();
});
