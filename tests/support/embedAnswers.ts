import assert from "node:assert/strict";
import { blank } from "../../src/model.ts";
import { EMBED_BRIDGE_SCRIPT } from "../../src/embedBridgeScript.ts";
import type { WorksheetView } from "../../src/worksheets.ts";

type Call = (
  path: string,
  method?: string,
  value?: unknown,
  cookie?: string,
  source?: string,
) => Promise<Response>;

const TINY_JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

/**
 * Saving embedded apps' results into worksheet answers (docs/embed-apps.md),
 * server side. Runs against both servers:
 * - the bridge script and the author docs are served at /v1/
 * - works carrying answer links save, and malformed links are dropped
 *   without rejecting the work
 * - the values an app produces go through the existing answer path, which
 *   keeps enforcing the respondent, the open worksheet, the fields and
 *   their values (no new answer API exists for apps)
 */
export async function exerciseEmbedAnswers(
  call: Call,
  fetchPublic: (path: string, method?: string) => Promise<Response>,
  origin: string,
  id: string,
  owner: string,
  student: string,
  stranger: string,
) {
  // Bridge and docs, served by VHSlide itself for apps hosted elsewhere.
  const bridge = await fetchPublic("/v1/embed-bridge.js");
  assert.equal(bridge.status, 200);
  assert.match(bridge.headers.get("content-type") ?? "", /javascript/);
  assert.equal(bridge.headers.get("access-control-allow-origin"), "*");
  assert.equal(await bridge.text(), EMBED_BRIDGE_SCRIPT);
  assert.equal((await fetchPublic("/v1/embed-bridge.js", "HEAD")).status, 200);
  const doc = await fetchPublic("/v1/embed-apps.md");
  assert.equal(doc.status, 200);
  assert.match(doc.headers.get("content-type") ?? "", /text\/plain/);
  assert.ok(
    (await doc.text()).includes(
      `<script src="${origin}/v1/embed-bridge.js"></script>`,
    ),
  );
  const prompt = await fetchPublic("/v1/embed-apps-prompt.md");
  assert.equal(prompt.status, 200);
  const promptText = await prompt.text();
  assert.ok(promptText.includes(`<script src="${origin}/v1/embed-bridge.js">`));
  assert.ok(!promptText.includes("https://（VHSlide のアドレス）"));

  // A worksheet with one field per value kind the apps can fill.
  const base = `/api/decks/${id}/worksheets`;
  const created = await call(
    base,
    "POST",
    {
      title: "アプリの結果",
      description: "",
      fields: [
        {
          id: "summary",
          label: "まとめ",
          kind: "text",
          options: [],
          placeholder: "",
          section: "",
          wide: true,
        },
        {
          id: "pick",
          label: "選んだもの",
          kind: "single",
          options: ["赤", "青"],
          placeholder: "",
          section: "",
          wide: false,
        },
        {
          id: "picture",
          label: "グラフ",
          kind: "drawing",
          options: [],
          placeholder: "",
          section: "",
          wide: true,
        },
      ],
    },
    owner,
  );
  assert.equal(created.status, 200, await created.clone().text());
  const sheets = ((await created.json()) as { worksheets: WorksheetView[] })
    .worksheets;
  const sheet = sheets.find((s) => s.title === "アプリの結果")!;
  assert.ok(sheet);

  // A work whose app links outputs to those fields, plus malformed links.
  const slide = blank(0, 0);
  slide.elements = [
    {
      id: "embedded-app",
      type: "shape",
      x: 10,
      y: 10,
      w: 400,
      h: 300,
      shape: "rounded",
      fill: "#ffffff",
      stroke: "#587d59",
      color: "#173d38",
      fontSize: 20,
      text: "アプリ",
      embed: {
        url: "https://example.com/app",
        declared: [
          { key: "summary", label: "まとめ", type: "text" },
          { key: "choice", label: "選択", type: "choice" },
          { key: "chart", label: "グラフ", type: "image" },
        ],
        outputs: [
          {
            key: "summary",
            deckId: id,
            worksheetId: sheet.id,
            fieldId: "summary",
          },
          { key: "choice", deckId: id, worksheetId: sheet.id, fieldId: "pick" },
          {
            key: "chart",
            deckId: id,
            worksheetId: sheet.id,
            fieldId: "picture",
          },
          {
            key: "bad key",
            deckId: id,
            worksheetId: sheet.id,
            fieldId: "summary",
          },
          {
            key: "x",
            deckId: "not-a-deck",
            worksheetId: sheet.id,
            fieldId: "pick",
          },
        ],
      },
    } as never,
  ];
  const work = await call(
    "/api/decks",
    "POST",
    { version: 1, title: "アプリつきの作品", slides: [slide] },
    owner,
  );
  assert.equal(work.status, 201, await work.clone().text());
  const workId = ((await work.json()) as { id: string }).id;
  const backup = await call(
    `/api/decks/${workId}/backup`,
    "GET",
    undefined,
    owner,
  );
  assert.equal(backup.status, 200);
  const embed = (
    (await backup.json()) as {
      deck: { slides: { elements: { embed?: { outputs?: unknown[] } }[] }[] };
    }
  ).deck.slides[0].elements[0].embed;
  assert.equal(embed?.outputs?.length, 3);

  const answer = (values: Record<string, unknown>, who = student) =>
    call(`${base}/${sheet.id}/answer`, "POST", { values, patch: true }, who);

  // Draft worksheet: nobody can save yet.
  assert.equal((await answer({ summary: "まとめ" })).status, 409);
  const opened = await call(
    `${base}/${sheet.id}/status`,
    "POST",
    { status: "open" },
    owner,
  );
  assert.equal(opened.status, 200);

  // What the parent saves for text / choice / image passes.
  assert.equal((await answer({ summary: "アプリのまとめ" })).status, 200);
  assert.equal((await answer({ pick: [1] })).status, 200);
  assert.equal((await answer({ picture: TINY_JPEG })).status, 200);
  // The server keeps validating even if a page skipped its checks.
  assert.equal((await answer({ summary: "あ".repeat(2001) })).status, 400);
  assert.equal((await answer({ pick: ["赤"] })).status, 400);
  assert.equal(
    (await answer({ picture: "data:image/png;base64,iVBORw0KGgo=" })).status,
    400,
  );
  assert.equal((await answer({ "other-field": "x" })).status, 400);
  // Outsiders cannot write into the worksheet at all.
  assert.notEqual(
    (await answer({ summary: "なりすまし" }, stranger)).status,
    200,
  );

  // The student reads back only their own values; the host sees them as answers.
  const own = (
    (await (await call(base, "GET", undefined, student)).json()) as {
      worksheets: WorksheetView[];
    }
  ).worksheets.find((s) => s.id === sheet.id)!;
  assert.equal(own.own?.values.summary, "アプリのまとめ");
  assert.deepEqual(own.own?.values.pick, [1]);
  assert.equal(own.own?.values.picture, TINY_JPEG);
  assert.equal(own.results, undefined);
  const hostView = (
    (await (await call(base, "GET", undefined, owner)).json()) as {
      worksheets: WorksheetView[];
    }
  ).worksheets.find((s) => s.id === sheet.id)!;
  assert.ok(
    hostView.results?.responses.some(
      (r) => r.values.summary === "アプリのまとめ",
    ),
  );

  // Closed worksheet: saving stops.
  await call(`${base}/${sheet.id}/status`, "POST", { status: "closed" }, owner);
  assert.equal((await answer({ summary: "閉じた後" })).status, 409);
}
