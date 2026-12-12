import { describe, expect, it } from "vitest";
import {
  clampInspectorScale,
  DEFAULT_INSPECTOR_SCALE,
  MAX_INSPECTOR_SCALE,
  MIN_INSPECTOR_SCALE,
} from "./workspacePreferences";

describe("clampInspectorScale", () => {
  it("keeps the default inside the range", () => {
    expect(DEFAULT_INSPECTOR_SCALE).toBeGreaterThan(MIN_INSPECTOR_SCALE);
    expect(DEFAULT_INSPECTOR_SCALE).toBeLessThan(MAX_INSPECTOR_SCALE);
    expect(clampInspectorScale(DEFAULT_INSPECTOR_SCALE)).toBe(
      DEFAULT_INSPECTOR_SCALE,
    );
  });

  it("rounds and clamps to the supported range", () => {
    expect(clampInspectorScale(125.4)).toBe(125);
    expect(clampInspectorScale(125.6)).toBe(126);
    expect(clampInspectorScale(10)).toBe(MIN_INSPECTOR_SCALE);
    expect(clampInspectorScale(999)).toBe(MAX_INSPECTOR_SCALE);
  });
});
