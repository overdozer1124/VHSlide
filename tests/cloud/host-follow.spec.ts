import { test, expect, type Page } from "@playwright/test";
import { WebSocket } from "ws";
import { COLLABORATION_PROTOCOL } from "../../src/collaborationProtocol";
import { scopeFixture, scopeLogin, scopeOrigin } from "../support/scopeCloud";
async function controller(page: Page, id: string) {
  const cookie = (await page.context().cookies())
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const ws = new WebSocket(`ws://127.0.0.1:3187/api/decks/${id}/live`, {
    headers: { Origin: scopeOrigin, Cookie: cookie },
  });
  const messages: any[] = [];
  ws.on("message", (data, binary) => {
    if (!binary) messages.push(JSON.parse(data.toString()));
  });
  await new Promise<void>((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  await expect
    .poll(() => messages.some((m) => m.type === "follow-state"))
    .toBe(true);
  return {
    close: () => ws.close(),
    current: () =>
      messages.filter((m) => m.type === "follow-state").at(-1)?.state,
    send: async (action: string, target?: object, sessionId?: string) => {
      const request = crypto.randomUUID();
      ws.send(
        JSON.stringify({
          type: "follow-control",
          protocol: COLLABORATION_PROTOCOL,
          id: request,
          action,
          target,
          sessionId,
        }),
      );
      await expect
        .poll(() => messages.some((m) => m.requestId === request))
        .toBe(true);
      const message = messages.find((m) => m.requestId === request);
      expect(message.type).toBe("follow-state");
      return message.state;
    },
  };
}
test("step 2 receives page and map targets without replacing the guest editor", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-follow-host`),
    name = `${info.project.name}-follow-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin });
  const guest = await context.newPage();
  const host = await controller(page, id);
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await guest.locator(".thumbnail").first().click();
    await expect(guest.locator(".workspace-flight")).toHaveCount(0);
    const before = await guest
      .locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")
      .elementHandle();
    const running = await host.send("start", {
      mode: "page",
      sheetId: "main",
      pageId: "p11",
    });
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    const assertFillsPage = async () => {
      await expect
        .poll(async () => {
          const frame = await guest.locator(".host-follow-page").boundingBox();
          const canvas = await guest
            .locator(".host-follow-page .slide-canvas")
            .boundingBox();
          const viewport = guest.viewportSize()!;
          if (!frame || !canvas) return { fills: false, fits: false };
          const ratio =
            canvas.width /
            Math.min(frame.width - 20, ((frame.height - 55) * 16) / 9);
          return {
            fills: ratio > 0.9 && ratio < 1.1,
            fits:
              canvas.x >= -1 &&
              canvas.y >= -1 &&
              canvas.x + canvas.width <= viewport.width + 1 &&
              canvas.y + canvas.height <= viewport.height + 1,
          };
        })
        .toEqual({ fills: true, fits: true });
    };
    await assertFillsPage();
    await expect(
      guest.locator(".host-follow-overlay > header strong"),
    ).toHaveText(`${info.project.name}-follow-hostさんの画面を表示中`);
    for (const size of [
      { width: 1366, height: 768 },
      { width: 1024, height: 600 },
      { width: 1920, height: 1080 },
    ]) {
      await guest.setViewportSize(size);
      await assertFillsPage();
    }
    await guest.screenshot({ path: info.outputPath("guest-page-fit.png") });
    await host.send(
      "move",
      { mode: "map", sheetId: "other", pageId: "q00" },
      running.sessionId,
    );
    await expect(
      guest.getByLabel("ホストの全体マップ", { exact: true }),
    ).toBeVisible();
    await host.send(
      "move",
      { mode: "page", sheetId: "main", pageId: "p11" },
      running.sessionId,
    );
    await assertFillsPage();
    await host.send("stop", undefined, running.sessionId);
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    expect(await before!.evaluate((n) => n.isConnected)).toBe(true);
  } finally {
    host.close();
    await context.close();
  }
});

test("guests stay on the followed page when follow ends", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-stay-host`),
    name = `${info.project.name}-stay-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin });
  const guest = await context.newPage();
  const host = await controller(page, id);
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await guest.locator(".thumbnail").first().click();
    await expect(guest.locator(".workspace-flight")).toHaveCount(0);
    await expect(guest.locator(".canvas-page-position")).toContainText(
      "1.1",
    );
    const running = await host.send("start", {
      mode: "page",
      sheetId: "main",
      pageId: "p11",
    });
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await host.send("stop", undefined, running.sessionId);
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    // The guest remains on the followed page instead of returning to 1.1.
    await expect(guest.locator(".canvas-page-position")).toContainText(
      "2.2",
    );
    await expect(
      guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas"),
    ).toContainText("S2.2");
    // A follow onto another sheet also lands the guest on that sheet's page.
    const second = await host.send("start", {
      mode: "page",
      sheetId: "other",
      pageId: "q00",
    });
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "q00",
    );
    await host.send("stop", undefined, second.sessionId);
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    await expect(
      guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas"),
    ).toContainText("OTHER");
  } finally {
    host.close();
    await context.close();
  }
});

test("step 3 host toggles once and guests cannot navigate, edit or leave following", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-host-toggle`),
    name = `${info.project.name}-locked-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await context.newPage();
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await guest.locator(".thumbnail").first().click();
    await expect(guest.locator(".workspace-flight")).toHaveCount(0);
    const original = await guest
      .locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")
      .elementHandle();
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(
      guest.getByLabel("ホストの全体マップ", { exact: true }),
    ).toBeVisible();
    await expect(
      guest.getByRole("button", { name: "全員の画面を同期", exact: true }),
    ).toHaveCount(0);
    await page.locator(".thumbnail").nth(4).click();
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await guest.keyboard.press("Escape");
    await guest.keyboard.press("ArrowRight");
    await guest.keyboard.press("Control+z");
    await guest.keyboard.type("変更しない");
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await page
      .getByRole("button", { name: "全体マップへ", exact: true })
      .click();
    await expect(
      guest.getByLabel("ホストの全体マップ", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".workspace-flight")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("host-map.png") });
    await guest.screenshot({ path: info.outputPath("guest-follow-map.png") });
    const observer = await controller(page, id);
    try {
      const revision = observer.current().revision;
      await expect
        .poll(() => observer.current()?.revision, { timeout: 20000 })
        .toBeGreaterThan(revision);
      await expect(guest.locator(".host-follow-overlay")).toHaveCount(1);
    } finally {
      observer.close();
    }
    await toggle.click();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    expect(await original!.evaluate((n) => n.isConnected)).toBe(true);
    // Follow ends with the guest staying on the followed page (2.2).
    await expect(guest.locator(".canvas-page-position")).toContainText("2.2");
  } finally {
    await context.close();
  }
});

test("step 4 saves in-progress text in the background when follow starts, and the guest stays on the followed page when it ends", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-editing-host`),
    name = `${info.project.name}-editing-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await context.newPage();
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await guest.locator(".thumbnail").first().click();
    await expect(guest.locator(".workspace-flight")).toHaveCount(0);
    await guest.locator(".editor-workspace .element").first().click();
    const input = guest.locator(".editor-workspace .ql-editor");
    await input.fill("編集中の内容を保持します");
    await guest.evaluate(() => {
      const v = { notice: 0, page: 0 };
      (window as any).__followTiming = v;
      new MutationObserver(() => {
        if (document.querySelector(".host-follow-notice") && !v.notice)
          v.notice = performance.now();
        if (document.querySelector(".host-follow-page") && !v.page)
          v.page = performance.now();
      }).observe(document.body, { subtree: true, childList: true });
    });
    await page.locator(".thumbnail").nth(4).click();
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await expect(
      guest.getByText(
        "ホストが集合をかけました。入力中だった内容は保存されています。",
        { exact: true },
      ),
    ).toBeVisible();
    // The in-progress edit was committed and closed in the background:
    // the guest's own page underneath now shows the saved text as a
    // finished element, and no live editor remains.
    await expect(guest.locator(".editor-workspace .editing-element")).toHaveCount(0);
    await expect(guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")).toContainText(
      "編集中の内容を保持します",
    );
    await guest.keyboard.type("変更されない");
    await expect(guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")).toContainText(
      "編集中の内容を保持します",
    );
    await expect(guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")).not.toContainText(
      "変更されない",
    );
    await toggle.click();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    // The guest stays on the followed page; they are not returned to
    // the page they were editing, and no editor reopens.
    await expect(guest.locator(".canvas-page-position")).toContainText("2.2");
    await expect(guest.locator(".editor-workspace .editing-element")).toHaveCount(0);
    const timing = await guest.evaluate(() => (window as any).__followTiming);
    expect(timing.notice).toBeGreaterThan(0);
    expect(timing.page).toBeGreaterThan(timing.notice);
    // The saved text is still there when the guest goes back to the page.
    await guest.getByRole("button", { name: "全体マップへ", exact: true }).click();
    await guest.locator(".slide-card").first().click();
    await expect(guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")).toContainText(
      "編集中の内容を保持します",
    );
  } finally {
    await context.close();
  }
});

test("step 4 Chromium IME composition begun before following can commit without losing text", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-ime-host`),
    name = `${info.project.name}-ime-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await context.newPage();
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await guest.locator(".thumbnail").first().click();
    await expect(guest.locator(".workspace-flight")).toHaveCount(0);
    await guest.locator(".editor-workspace .element").first().click();
    const input = guest.locator(".editor-workspace .ql-editor");
    await input.fill("最初の文");
    await input.press("End");
    const cdp = await context.newCDPSession(guest);
    await cdp.send("Input.imeSetComposition", {
      text: "にほん",
      selectionStart: 3,
      selectionEnd: 3,
    });
    await expect(input).toContainText("にほん");
    await page.locator(".thumbnail").nth(4).click();
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await cdp.send("Input.insertText", { text: "日本" });
    // The composition commits and the text is saved in the background;
    // the guest's own page underneath shows the finished text.
    await expect(guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")).toContainText(
      "最初の文日本",
    );
    await toggle.click();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    // The guest stays on the followed page instead of returning to the
    // editor, and the committed text survives on their own page.
    await expect(guest.locator(".canvas-page-position")).toContainText("2.2");
    await guest.getByRole("button", { name: "全体マップへ", exact: true }).click();
    await guest.locator(".slide-card").first().click();
    await expect(guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")).toContainText(
      "最初の文日本",
    );
    await cdp.detach();
  } finally {
    await context.close();
  }
});

test("step 5 temporarily shows unassigned pages and maps without changing saved restrictions or the editing session", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-restricted-host`),
    name = `${info.project.name}-restricted-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
        data: {
          recipients: [
            {
              email: `${name}@example.test`,
              access: {
                mode: "scoped",
                comment: true,
                rows: [{ sheetId: "main", index: 0 }],
                columns: [],
                slides: [],
              },
            },
          ],
        },
      })
    ).status(),
  ).toBe(200);
  // The guest display policy lives in the teacher console.
  await page
    .getByRole("button", { name: "授業コンソール", exact: true })
    .click();
  await page.getByLabel("ゲストの表示範囲").selectOption("assigned");
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
  await expect(page.locator(".cloud-presence")).toContainText(
    "クラウドに保存済み",
  );
  const context = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await context.newPage();
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await expect(guest.locator(".slide-card")).toHaveCount(3);
    await guest.locator(".thumbnail").first().click();
    await expect(guest.locator(".workspace-flight")).toHaveCount(0);
    const before = await guest
      .locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas")
      .elementHandle();
    const cache = () =>
      guest.evaluate(
        (key) => localStorage.getItem(`vhslide-cloud-deck:${key}`),
        id,
      );
    const saved = await cache();
    await page.locator(".thumbnail").nth(4).click();
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await expect(
      guest.locator(".host-follow-page [contenteditable=true]"),
    ).toHaveCount(0);
    await expect(guest.locator(".host-follow-page .resize-handle")).toHaveCount(
      0,
    );
    await page
      .getByRole("button", { name: "全体マップへ", exact: true })
      .click();
    await expect(
      guest.getByLabel("ホストの全体マップ", { exact: true }),
    ).toBeVisible();
    await expect(guest.locator(".follow-map-card")).toHaveCount(9);
    expect(await cache()).toBe(saved);
    await toggle.click();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    expect(await before!.evaluate((n) => n.isConnected)).toBe(true);
    await expect(guest.locator(".canvas-page-position")).toContainText("1.1");
    await guest
      .getByRole("button", { name: "全体マップへ", exact: true })
      .click();
    await expect(guest.locator(".slide-card")).toHaveCount(3);
    await expect(
      guest.getByRole("button", { name: "マップをフィルタ", exact: true }),
    ).toBeDisabled();
  } finally {
    await context.close();
  }
});

test("step 6 reload and network reconnection restore follow, controller close releases guest", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-reconnect-host`),
    name = `${info.project.name}-reconnect-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await context.newPage();
  const host = await controller(page, id);
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    const target = { mode: "page", sheetId: "main", pageId: "p11" };
    await host.send("start", target);
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await guest.reload();
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    await context.setOffline(true);
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    await context.setOffline(false);
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    host.close();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    await expect(
      guest.getByRole("button", { name: "マップをフィルタ", exact: true }),
    ).toBeEnabled();
  } finally {
    host.close();
    await context.close();
  }
});

test("40 connections include rendered guest page latency under one second", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-latency-host`),
    name = `${info.project.name}-latency-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin }),
    guest = await context.newPage(),
    sockets: Awaited<ReturnType<typeof controller>>[] = [];
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    // Two app sockets + initiating controller + 37 passive guest sockets = 40.
    const host = await controller(page, id);
    sockets.push(host);
    for (let i = 0; i < 37; i++) sockets.push(await controller(guest, id));
    const target = { mode: "page", sheetId: "main", pageId: "p00" },
      started = await host.send("start", target);
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p00",
    );
    const samples: number[] = [];
    for (let i = 0; i < 20; i++) {
      const pageId = i % 2 ? "p00" : "p11",
        before = performance.now();
      await host.send("move", { ...target, pageId }, started.sessionId);
      await expect(guest.locator(".host-follow-page")).toHaveAttribute(
        "data-follow-page",
        pageId,
      );
      // Wait a paint opportunity, not merely receipt of the server packet.
      await guest.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      samples.push(performance.now() - before);
    }
    const sorted = [...samples].sort((a, b) => a - b),
      p95 = sorted[18];
    const metrics = {
      backend: process.env.VHSLIDE_TEST_BACKEND ?? "node",
      project: info.project.name,
      connections: 40,
      renderedGuests: 1,
      samples: 20,
      p95Ms: p95,
      maxMs: Math.max(...samples),
      allMs: samples,
    };
    console.log("FOLLOW_RENDER_40_METRICS " + JSON.stringify(metrics));
    await info.attach("follow-render-40.json", {
      body: JSON.stringify(metrics, null, 2),
      contentType: "application/json",
    });
    expect(p95).toBeLessThanOrEqual(1000);
    await host.send("stop", undefined, started.sessionId);
  } finally {
    for (const socket of sockets) socket.close();
    await context.close();
  }
});

test("step 7 presenting strips the guest follow view down to the slide", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-present-host`),
    name = `${info.project.name}-present-guest`;
  expect(
    (
      await page.request.post(`/api/decks/${id}/recipients`, {
        headers: { Origin: scopeOrigin },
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
  const context = await browser.newContext({ baseURL: scopeOrigin });
  const guest = await context.newPage();
  try {
    await scopeLogin(guest, name);
    await guest.goto(`/?room=${id}`);
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.locator(".thumbnail").nth(4).click();
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
    );
    // Follow chrome is there while the host is not presenting.
    await expect(guest.locator(".host-follow-overlay > header")).toBeVisible();
    await expect(guest.locator(".host-follow-page > p")).toBeVisible();
    await page.getByRole("button", { name: "発表する", exact: true }).click();
    await expect(page.locator(".present-mode")).toBeVisible();
    // While the host presents, the guest sees the slide alone, filling
    // the window: no header, no notice, no page label.
    await expect(
      guest.locator(".host-follow-overlay.is-presenting"),
    ).toBeVisible();
    await expect(guest.locator(".host-follow-overlay > header")).toHaveCount(0);
    await expect(guest.locator(".host-follow-notice")).toHaveCount(0);
    await expect(guest.locator(".host-follow-page > p")).toHaveCount(0);
    await expect
      .poll(async () => {
        const canvas = await guest
          .locator(".host-follow-page .slide-canvas")
          .boundingBox();
        const viewport = guest.viewportSize()!;
        if (!canvas) return false;
        return (
          Math.abs(
            canvas.width - Math.min(viewport.width, (viewport.height * 16) / 9),
          ) < 2 &&
          canvas.x >= -1 &&
          canvas.y >= -1 &&
          canvas.x + canvas.width <= viewport.width + 1 &&
          canvas.y + canvas.height <= viewport.height + 1
        );
      })
      .toBe(true);
    // Leaving the presentation brings the follow chrome back.
    await page.keyboard.press("Escape");
    await expect(page.locator(".present-mode")).toHaveCount(0);
    await expect(guest.locator(".host-follow-overlay > header")).toBeVisible();
    await toggle.click();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("presenter delegation: a guest presents pages to the class, the host takes back by moving", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-presenter`),
    presenterName = `${info.project.name}-presenter-guest`,
    watcherName = `${info.project.name}-watcher-guest`;
  for (const name of [presenterName, watcherName]) {
    expect(
      (
        await page.request.post(`/api/decks/${id}/recipients`, {
          headers: { Origin: scopeOrigin },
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
  const presenterContext = await browser.newContext({ baseURL: scopeOrigin }),
    watcherContext = await browser.newContext({ baseURL: scopeOrigin }),
    presenter = await presenterContext.newPage(),
    watcher = await watcherContext.newPage();
  try {
    await scopeLogin(presenter, presenterName);
    await scopeLogin(watcher, watcherName);
    await presenter.goto(`/?room=${id}`);
    await watcher.goto(`/?room=${id}`);
    // The host opens a page and starts following in page mode.
    await page.locator(".thumbnail").nth(4).click();
    // The host writes speaker notes on this page; the presenter
    // reads them on their own device while presenting.
    await page
      .getByRole("button", { name: "スピーカーノート", exact: true })
      .click();
    await page
      .getByLabel("このスライドのスピーカーノート", { exact: true })
      .fill("発表のメモ：要点を話す");
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(presenter.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
      { timeout: 20_000 },
    );
    await expect(watcher.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
      { timeout: 20_000 },
    );
    // The guest asks to present; the host approves on their screen.
    await presenter
      .getByRole("button", { name: "発表する（先生に許可をもらう）", exact: true })
      .click();
    await expect(page.locator(".host-follow-request")).toContainText(
      "発表を希望しています",
      { timeout: 20_000 },
    );
    await page
      .getByRole("button", { name: "承認して発表してもらう", exact: true })
      .click();
    await expect(presenter.locator(".host-follow-overlay")).toContainText(
      "あなたが発表中です",
      { timeout: 20_000 },
    );
    await expect(watcher.locator(".host-follow-overlay")).toContainText(
      "さんが発表中",
      { timeout: 20_000 },
    );
    await expect(page.locator(".host-follow-presenter-controls")).toContainText(
      "さんが発表中",
    );
    // The host machine enters the full-screen presentation on its
    // own when a student starts presenting.
    await expect(page.locator(".present-mode")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.2",
    );
    // The presenter can read this page's speaker notes on their
    // own device.
    await presenter
      .getByRole("button", { name: "ノートを見る", exact: true })
      .click();
    await expect(
      presenter.locator(".host-follow-presenter-notes"),
    ).toContainText("発表のメモ：要点を話す");
    // The presenter moves the class to the next page.
    await presenter
      .getByRole("button", { name: "次のページ", exact: true })
      .click();
    const moved = await presenter
      .locator(".host-follow-page")
      .getAttribute("data-follow-page");
    expect(moved).not.toBe("p11");
    await expect(watcher.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      moved!,
      { timeout: 20_000 },
    );
    // The notes panel follows the page: the next page has no notes.
    await expect(
      presenter.locator(".host-follow-presenter-notes"),
    ).toContainText("このページにノートはありません");
    await presenter
      .getByRole("button", { name: "ノートを閉じる", exact: true })
      .click();
    // The host's own screen tracks the presenter's page too: the host
    // machine feeds the room monitor, so it must show S2.3 (p21) now.
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText("S2.3", {
      timeout: 20_000,
    });
    // The presenter can also move with the arrow keys.
    await presenter.keyboard.press("ArrowRight");
    await expect(presenter.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p02",
      { timeout: 20_000 },
    );
    await expect(watcher.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p02",
      { timeout: 20_000 },
    );
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText("S3.1", {
      timeout: 20_000,
    });
    // The host leaves the presentation, then takes control back
    // simply by moving themselves. The presentation controls
    // auto-hide while the pointer rests mid-screen, so reveal
    // them first (a slow run can otherwise race the hide timer).
    await page.mouse.move(640, 10);
    await expect(page.locator(".present-mode")).toHaveAttribute(
      "data-controls-visible",
      "true",
      { timeout: 20_000 },
    );
    await page
      .getByRole("button", { name: "発表をおわる", exact: true })
      .click();
    await expect(page.locator(".present-mode")).toHaveCount(0);
    await page
      .getByRole("button", { name: "全体マップへ", exact: true })
      .click();
    await page.locator(".thumbnail").nth(0).click();
    await expect(presenter.locator(".host-follow-overlay")).toContainText(
      "さんの画面を表示中",
      { timeout: 20_000 },
    );
    await expect(
      presenter.getByRole("button", {
        name: "発表する（先生に許可をもらう）",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.locator(".host-follow-presenter-controls"),
    ).not.toContainText("さんが発表中");
    await toggle.click();
    await expect(presenter.locator(".host-follow-overlay")).toHaveCount(0);
  } finally {
    await presenterContext.close();
    await watcherContext.close();
  }
});

test("presenter delegation from the map: the presenter picks a page on the shared map", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-map-presenter`),
    presenterName = `${info.project.name}-map-presenter-guest`,
    watcherName = `${info.project.name}-map-watcher-guest`;
  for (const name of [presenterName, watcherName]) {
    expect(
      (
        await page.request.post(`/api/decks/${id}/recipients`, {
          headers: { Origin: scopeOrigin },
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
  const presenterContext = await browser.newContext({ baseURL: scopeOrigin }),
    watcherContext = await browser.newContext({ baseURL: scopeOrigin }),
    presenter = await presenterContext.newPage(),
    watcher = await watcherContext.newPage();
  try {
    await scopeLogin(presenter, presenterName);
    await scopeLogin(watcher, watcherName);
    await presenter.goto(`/?room=${id}`);
    await watcher.goto(`/?room=${id}`);
    // The host starts follow straight from the map view (no page open).
    const toggle = page.getByRole("button", {
      name: "全員の画面を同期",
      exact: true,
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(presenter.locator(".host-follow-map")).toBeVisible({
      timeout: 20_000,
    });
    await presenter
      .getByRole("button", { name: "発表する（先生に許可をもらう）", exact: true })
      .click();
    await expect(page.locator(".host-follow-request")).toContainText(
      "発表を希望しています",
      { timeout: 20_000 },
    );
    await page
      .getByRole("button", { name: "承認して発表してもらう", exact: true })
      .click();
    await expect(presenter.locator(".host-follow-presenter-bar")).toContainText(
      "マップのページを選ぶと",
      { timeout: 20_000 },
    );
    // The presenter picks the S2.3 page on the shared map.
    await presenter
      .locator('.follow-map-card[data-follow-page="p21"]')
      .click();
    await expect(presenter.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p21",
      { timeout: 20_000 },
    );
    await expect(watcher.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p21",
      { timeout: 20_000 },
    );
    // The host machine is in the full-screen presentation (it
    // entered when the student started presenting) and shows the
    // picked page.
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.3",
      { timeout: 20_000 },
    );
    await toggle.click();
    await expect(presenter.locator(".host-follow-overlay")).toHaveCount(0);
  } finally {
    await presenterContext.close();
    await watcherContext.close();
  }
});

test("gather-and-present: a guest asks, the host approves, follow and presentation start together", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-gather`),
    presenterName = `${info.project.name}-gather-guest`,
    watcherName = `${info.project.name}-gather-watcher`;
  for (const name of [presenterName, watcherName]) {
    expect(
      (
        await page.request.post(`/api/decks/${id}/recipients`, {
          headers: { Origin: scopeOrigin },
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
  const presenterContext = await browser.newContext({ baseURL: scopeOrigin }),
    watcherContext = await browser.newContext({ baseURL: scopeOrigin }),
    presenter = await presenterContext.newPage(),
    watcher = await watcherContext.newPage();
  try {
    await scopeLogin(presenter, presenterName);
    await scopeLogin(watcher, watcherName);
    await presenter.goto(`/?room=${id}`);
    await watcher.goto(`/?room=${id}`);
    // No follow is running. The guest opens the page they want to
    // present and asks for a gather-and-present from the present
    // menu.
    await presenter.locator(".thumbnail").nth(4).click();
    await expect(
      presenter.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas"),
    ).toContainText("S2.2", { timeout: 20_000 });
    await presenter
      .getByRole("button", { name: "発表方法を選ぶ", exact: true })
      .click();
    await presenter
      .getByRole("menuitem", { name: /^集合をかけて発表/ })
      .click();
    // The guest waits; the host sees the request with its buttons.
    await expect(presenter.locator(".gather-request-bar")).toContainText(
      "許可を求めています",
      { timeout: 20_000 },
    );
    await expect(page.locator(".gather-request-bar")).toContainText(
      "さんが集合をかけて発表を求めています",
      { timeout: 20_000 },
    );
    await page
      .getByRole("button", { name: "承認して集合・発表を開始", exact: true })
      .click();
    // The follow and the delegation start together at the guest's
    // page, and the host machine enters the full-screen
    // presentation on its own.
    await expect(page.locator(".present-mode")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.2",
    );
    await expect(presenter.locator(".host-follow-overlay")).toContainText(
      "あなたが発表中です",
      { timeout: 20_000 },
    );
    await expect(watcher.locator(".host-follow-overlay")).toContainText(
      "さんが発表中",
      { timeout: 20_000 },
    );
    await expect(watcher.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
      { timeout: 20_000 },
    );
    // The presenter's connection drops and reconnects (a reload
    // here): they must land back in their own presentation and
    // keep driving, never locked out by the earlier connection.
    await presenter.reload();
    await expect(presenter.locator(".host-follow-overlay")).toContainText(
      "あなたが発表中です",
      { timeout: 20_000 },
    );
    // The presenter drives the class from there.
    await presenter
      .getByRole("button", { name: "次のページ", exact: true })
      .click();
    await expect(watcher.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p21",
      { timeout: 20_000 },
    );
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.3",
      { timeout: 20_000 },
    );
    // The presenter finishing ends the gathering too: everyone is
    // released — but the host STAYS in the presentation view, on
    // the slide that was being shown, now presenting on their own.
    await presenter
      .getByRole("button", { name: "発表を終える", exact: true })
      .click();
    await expect(presenter.locator(".host-follow-overlay")).toHaveCount(0, {
      timeout: 20_000,
    });
    await expect(watcher.locator(".host-follow-overlay")).toHaveCount(0, {
      timeout: 20_000,
    });
    await expect(page.locator(".present-mode")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.3",
      { timeout: 20_000 },
    );
    // The next student can ask right away: the watcher stayed on
    // the shown page, asks from there, and the request pops up
    // over the host's ongoing presentation; the host approves
    // from the popup.
    await watcher
      .getByRole("button", { name: "発表方法を選ぶ", exact: true })
      .click();
    await watcher
      .getByRole("menuitem", { name: /^集合をかけて発表/ })
      .click();
    const popup = page.locator(".gather-request-popup");
    await expect(popup).toContainText(
      "さんが集合をかけて発表を求めています",
      { timeout: 20_000 },
    );
    await popup
      .getByRole("button", { name: "承認して集合・発表を開始", exact: true })
      .click();
    await expect(watcher.locator(".host-follow-overlay")).toContainText(
      "あなたが発表中です",
      { timeout: 20_000 },
    );
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.3",
      { timeout: 20_000 },
    );
  } finally {
    await presenterContext.close();
    await watcherContext.close();
  }
});

test("gather requests reach the host over the presentation view", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-gather-popup`),
    guestName = `${info.project.name}-gather-popup-guest`;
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
    // Until the room loads, the map shows the local sample's thumbnails.
    await expect(guest.locator(".cloud-presence")).toContainText(
      "クラウドに保存済み",
    );
    await guest.locator(".thumbnail").nth(4).click();
    await expect(
      guest.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas"),
    ).toContainText("S2.2", { timeout: 20_000 });
    // The host starts their own presentation first.
    await page.locator(".thumbnail").nth(0).click();
    await page
      .getByRole("button", { name: "発表する", exact: true })
      .click();
    await expect(page.locator(".present-mode")).toBeVisible({
      timeout: 20_000,
    });
    // The guest asks; the request pops up over the presentation.
    await guest
      .getByRole("button", { name: "発表方法を選ぶ", exact: true })
      .click();
    await guest
      .getByRole("menuitem", { name: /^集合をかけて発表/ })
      .click();
    const popup = page.locator(".gather-request-popup");
    await expect(popup).toContainText(
      "さんが集合をかけて発表を求めています",
      { timeout: 20_000 },
    );
    // Denying clears the popup; the host keeps presenting and no
    // follow starts.
    await popup
      .getByRole("button", { name: "却下", exact: true })
      .click();
    await expect(popup).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator(".present-mode")).toBeVisible();
    await expect(guest.locator(".host-follow-overlay")).toHaveCount(0);
    // The guest asks again; approving from the popup starts the
    // follow and the delegation at the guest's page, and the
    // host's presentation shows that page.
    await guest
      .getByRole("button", { name: "発表方法を選ぶ", exact: true })
      .click();
    await guest
      .getByRole("menuitem", { name: /^集合をかけて発表/ })
      .click();
    await expect(popup).toContainText(
      "さんが集合をかけて発表を求めています",
      { timeout: 20_000 },
    );
    await popup
      .getByRole("button", { name: "承認して集合・発表を開始", exact: true })
      .click();
    await expect(guest.locator(".host-follow-overlay")).toContainText(
      "あなたが発表中です",
      { timeout: 20_000 },
    );
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.2",
      { timeout: 20_000 },
    );
  } finally {
    await guestContext.close();
  }
});

test("host gather-and-present: one action starts the follow and the presentation together", async ({
  page,
  browser,
}, info) => {
  const id = await scopeFixture(page, `${info.project.name}-host-gather`),
    guestName = `${info.project.name}-host-gather-guest`;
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
    // The host opens the page to start from and picks
    // "gather-and-present" from the presentation menu.
    await page.locator(".thumbnail").nth(4).click();
    await expect(
      page.locator(".editor-workspace .editor-slide-layer.is-current .slide-canvas"),
    ).toContainText("S2.2", { timeout: 20_000 });
    await page
      .getByRole("button", { name: "発表方法を選ぶ", exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: /^集合をかけて発表/ })
      .click();
    // The host is presenting that page full-screen, and the
    // guest is gathered onto it in the slide-only view.
    await expect(page.locator(".present-mode")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.2",
      { timeout: 20_000 },
    );
    await expect(
      guest.locator(".host-follow-overlay.is-presenting"),
    ).toBeVisible({ timeout: 20_000 });
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p11",
      { timeout: 20_000 },
    );
    // The class follows the host's presentation as it advances.
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".present-mode .present-slide-layer:not(.present-slide-kept) .slide-canvas")).toContainText(
      "S2.3",
      { timeout: 20_000 },
    );
    await expect(guest.locator(".host-follow-page")).toHaveAttribute(
      "data-follow-page",
      "p21",
      { timeout: 20_000 },
    );
  } finally {
    await guestContext.close();
  }
});
