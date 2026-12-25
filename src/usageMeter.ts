/** Display helpers for storage usage: how much of a byte limit is used,
 * when to warn, and how to print a byte count. Shared by the cloud panel
 * meter so the thresholds live in exactly one place. */

export type UsageLevel = "ok" | "warn" | "full";

/** Whole-percent of the limit in use, clamped to 0..100. */
export function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.max(0, Math.floor((used / limit) * 100)));
}

/** "warn" from 80% of the limit, "full" once the limit is reached. */
export function usageLevel(used: number, limit: number): UsageLevel {
  if (limit <= 0) return "ok";
  if (used >= limit) return "full";
  if (used / limit >= 0.8) return "warn";
  return "ok";
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) {
    const gb = bytes / 1_000_000_000;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)}GB`;
  }
  if (bytes >= 1_000_000) {
    const mb = bytes / 1_000_000;
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)}MB`;
  }
  if (bytes <= 0) return "0KB";
  return `${Math.max(1, Math.round(bytes / 1_000))}KB`;
}
