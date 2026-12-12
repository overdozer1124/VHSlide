import { useEffect, useState } from "react";

export const DEFAULT_ZOOM_STEPS = [60, 100];
export const MIN_RAIL_SCALE = 80;
export const MAX_RAIL_SCALE = 150;
export const clampRailScale = (value: number) =>
  Math.max(MIN_RAIL_SCALE, Math.min(MAX_RAIL_SCALE, Math.round(value)));
export const MIN_INSPECTOR_SCALE = 80;
export const MAX_INSPECTOR_SCALE = 200;
export const DEFAULT_INSPECTOR_SCALE = 115;
export const clampInspectorScale = (value: number) =>
  Math.max(
    MIN_INSPECTOR_SCALE,
    Math.min(MAX_INSPECTOR_SCALE, Math.round(value)),
  );
const KEY = "vhslide-workspace-preferences-v1";
type Preferences = {
  zoomSteps: number[];
  railCollapsed: boolean;
  inspectorCollapsed: boolean;
  railScale: number;
  inspectorScale: number;
  railNumbers: boolean;
};
export function parseZoomSteps(text: string): number[] {
  const values = text
    .trim()
    .split(/[\s,、，%％]+/)
    .filter(Boolean)
    .map(Number);
  if (
    !values.length ||
    values.some(
      (value) => !Number.isInteger(value) || value < 10 || value > 300,
    )
  )
    throw new Error(
      "倍率は10〜300の整数を、カンマや空白で区切って入力してください。",
    );
  return [...new Set(values)].sort((a, b) => a - b);
}
export function closestZoom(steps: number[], percent = 100) {
  return steps.reduce((best, value) =>
    Math.abs(value - percent) < Math.abs(best - percent) ? value : best,
  );
}
function initial(): Preferences {
  const fallback = {
    zoomSteps: [...DEFAULT_ZOOM_STEPS],
    railCollapsed: false,
    inspectorCollapsed: false,
    railScale: 100,
    inspectorScale: DEFAULT_INSPECTOR_SCALE,
    railNumbers: false,
  };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      !stored ||
      !Array.isArray(stored.zoomSteps) ||
      stored.zoomSteps.some((value: unknown) => typeof value !== "number")
    )
      return fallback;
    return {
      zoomSteps: parseZoomSteps(stored.zoomSteps.join(",")),
      railCollapsed: stored.railCollapsed === true,
      railNumbers: stored.railNumbers === true,
      inspectorCollapsed: stored.inspectorCollapsed === true,
      railScale:
        typeof stored.railScale === "number" &&
        Number.isFinite(stored.railScale)
          ? clampRailScale(stored.railScale)
          : 100,
      inspectorScale:
        typeof stored.inspectorScale === "number" &&
        Number.isFinite(stored.inspectorScale)
          ? clampInspectorScale(stored.inspectorScale)
          : DEFAULT_INSPECTOR_SCALE,
    };
  } catch {
    return fallback;
  }
}
export function useWorkspacePreferences() {
  const [preferences, setPreferences] = useState(initial);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(preferences));
    } catch {
      /* Editing remains available if browser storage is full. */
    }
  }, [preferences]);
  return [preferences, setPreferences] as const;
}
