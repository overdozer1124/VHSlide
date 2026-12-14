import { describe, expect, it } from "vitest";
import {
  clampInspectorScale,
  DEFAULT_INSPECTOR_SCALE,
  MAX_INSPECTOR_SCALE,
  MIN_INSPECTOR_SCALE,
  normalizeInspectorScale,
  PREVIOUS_DEFAULT_INSPECTOR_SCALE,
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

describe("normalizeInspectorScale", () => {
  it("moves a stored previous default to the new default", () => {
    expect(normalizeInspectorScale(PREVIOUS_DEFAULT_INSPECTOR_SCALE)).toBe(
      DEFAULT_INSPECTOR_SCALE,
    );
  });

  it("keeps a width the user actually chose", () => {
    expect(normalizeInspectorScale(140)).toBe(140);
    expect(normalizeInspectorScale(90)).toBe(90);
  });

  it("falls back to the default for missing or invalid values", () => {
    expect(normalizeInspectorScale(undefined)).toBe(DEFAULT_INSPECTOR_SCALE);
    expect(normalizeInspectorScale("130")).toBe(DEFAULT_INSPECTOR_SCALE);
    expect(normalizeInspectorScale(Number.NaN)).toBe(DEFAULT_INSPECTOR_SCALE);
  });
});
