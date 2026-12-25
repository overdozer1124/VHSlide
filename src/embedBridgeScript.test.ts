import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBED_BRIDGE_SCRIPT } from "./embedBridgeScript";
import { embedDoc } from "./embedDocs";

describe("generated files", () => {
  it("the bridge string matches its readable source", () => {
    expect(EMBED_BRIDGE_SCRIPT).toBe(
      readFileSync(new URL("./embed-bridge.js", import.meta.url), "utf8"),
    );
  });
  it("the served docs match docs/ and carry this VHSlide's address", () => {
    const doc = embedDoc("/v1/embed-apps.md", "https://vhslide.example.org");
    const source = readFileSync(
      new URL("../docs/embed-apps.md", import.meta.url),
      "utf8",
    );
    expect(doc).toBe(
      source
        .split("https://（VHSlide のアドレス）")
        .join("https://vhslide.example.org"),
    );
    expect(doc).toContain(
      '<script src="https://vhslide.example.org/v1/embed-bridge.js"></script>',
    );
    expect(
      embedDoc("/v1/embed-apps-prompt.md", "https://x.test")?.length,
    ).toBeGreaterThan(1000);
    expect(embedDoc("/v1/other.md", "https://x.test")).toBeUndefined();
    expect(embedDoc("/v1/constructor", "https://x.test")).toBeUndefined();
  });
});

type Sent = { message: Record<string, unknown>; origin: string };

/** A frame with a parent window, enough for the bridge to run. */
function frame() {
  const sent: Sent[] = [];
  const listeners: ((event: unknown) => void)[] = [];
  const parent = {
    postMessage: (message: Record<string, unknown>, origin: string) =>
      sent.push({ message, origin }),
  };
  const window: Record<string, unknown> = {
    parent,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: number) => clearTimeout(id),
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      if (type === "message") listeners.push(fn);
    },
    console,
  };
  const context = { window, document: {}, Promise };
  const load = () => runInNewContext(EMBED_BRIDGE_SCRIPT, context);
  const receive = (
    data: unknown,
    origin = "https://vhslide.test",
    source: unknown = parent,
  ) => listeners.forEach((fn) => fn({ data, origin, source }));
  const api = () =>
    window.VHSlideEmbed as Record<string, (...a: unknown[]) => unknown>;
  return { sent, load, receive, api, listeners, window };
}

const ready = (outputs: Record<string, unknown>, writable = true) => ({
  type: "vhslide-embed:ready",
  version: 1,
  role: "respondent",
  readonly: false,
  writable,
  accepts: ["text"],
  outputs,
  stateSupported: false,
});

describe("bridge helpers (VHSlideEmbed)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("declares outputs and resends hello until ready arrives", () => {
    const f = frame();
    f.load();
    f.api().declare({
      outputs: [{ key: "memo", label: "メモ", type: "text" }],
      app: { name: "見本" },
    });
    expect(f.sent[0]).toEqual({
      message: {
        type: "vhslide-embed:hello",
        version: 1,
        app: { name: "見本" },
        outputs: [{ key: "memo", label: "メモ", type: "text" }],
        wantsState: false,
      },
      origin: "*",
    });
    vi.advanceTimersByTime(1600);
    expect(f.sent).toHaveLength(2);
    f.receive(ready({ memo: { linked: true } }));
    vi.advanceTimersByTime(10_000);
    expect(f.sent).toHaveLength(2);
  });

  it("coalesces sends, and sends only linked outputs while writable, to the parent's origin", () => {
    const f = frame();
    f.load();
    const readyInfo: unknown[] = [];
    f.api().onReady((info: unknown) => readyInfo.push(info));
    f.api().declare({
      outputs: [{ key: "memo", label: "メモ", type: "text" }],
    });
    // Sent before ready: kept until ready arrives.
    f.api().send("memo", "あ");
    f.api().send("memo", "あい");
    f.api().send("other", "x");
    vi.advanceTimersByTime(1500);
    expect(
      f.sent.filter((s) => s.message.type === "vhslide-embed:output"),
    ).toEqual([]);
    f.receive(
      ready({
        memo: { linked: true, value: "前の値" },
        other: { linked: false },
      }),
    );
    expect(readyInfo).toHaveLength(1);
    vi.advanceTimersByTime(1100);
    expect(
      f.sent.filter((s) => s.message.type === "vhslide-embed:output"),
    ).toEqual([
      {
        message: {
          type: "vhslide-embed:output",
          version: 1,
          key: "memo",
          value: "あい",
        },
        origin: "https://vhslide.test",
      },
    ]);
    // Not writable (e.g. the teacher's screen): nothing is sent.
    f.receive(ready({ memo: { linked: true } }, false));
    f.api().send("memo", "先生の操作");
    vi.advanceTimersByTime(1100);
    expect(
      f.sent.filter((s) => s.message.type === "vhslide-embed:output"),
    ).toHaveLength(1);
  });

  it("ignores messages that are not from the parent window or from a newer version", () => {
    const f = frame();
    f.load();
    const seen: unknown[] = [];
    f.api().onReady((info: unknown) => seen.push(info));
    f.receive(ready({}), "https://evil.test", {});
    f.receive({ ...ready({}), version: 2 });
    expect(seen).toEqual([]);
    f.receive(ready({}));
    expect(seen).toHaveLength(1);
  });

  it("does not send saved state while the host does not support it", () => {
    const f = frame();
    f.load();
    f.api().declare({ outputs: [], wantsState: true });
    f.receive(ready({}));
    f.api().saveState("{}");
    vi.advanceTimersByTime(1100);
    expect(
      f.sent.filter((s) => s.message.type === "vhslide-embed:state-save"),
    ).toEqual([]);
  });

  it("works only once when loaded twice (injected and linked)", () => {
    const f = frame();
    f.load();
    const first = f.api();
    const count = f.listeners.length;
    f.load();
    expect(f.api()).toBe(first);
    expect(f.listeners).toHaveLength(count);
  });

  it("is harmless when the app is opened on its own", () => {
    const f = frame();
    f.window.parent = f.window;
    f.load();
    f.api().declare({ outputs: [{ key: "a", label: "A", type: "text" }] });
    f.api().send("a", "x");
    vi.advanceTimersByTime(5000);
    expect(f.api().embedded).toBe(false);
    expect(f.listeners).toHaveLength(0);
  });
});
