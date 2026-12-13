import { describe, expect, it } from "vitest";
import { formatBytes, usageLevel, usagePercent } from "./usageMeter";

describe("usageMeter", () => {
  it("computes a clamped whole percent", () => {
    expect(usagePercent(0, 500_000_000)).toBe(0);
    expect(usagePercent(250_000_000, 500_000_000)).toBe(50);
    expect(usagePercent(399_999_999, 500_000_000)).toBe(79);
    expect(usagePercent(400_000_000, 500_000_000)).toBe(80);
    expect(usagePercent(600_000_000, 500_000_000)).toBe(100);
    expect(usagePercent(10, 0)).toBe(0);
  });

  it("warns from 80% and reports full at the limit", () => {
    expect(usageLevel(0, 500_000_000)).toBe("ok");
    expect(usageLevel(399_999_999, 500_000_000)).toBe("ok");
    expect(usageLevel(400_000_000, 500_000_000)).toBe("warn");
    expect(usageLevel(499_999_999, 500_000_000)).toBe("warn");
    expect(usageLevel(500_000_000, 500_000_000)).toBe("full");
    expect(usageLevel(500_000_001, 500_000_000)).toBe("full");
    expect(usageLevel(10, 0)).toBe("ok");
  });

  it("formats bytes the way the panel already did", () => {
    expect(formatBytes(0)).toBe("0KB");
    expect(formatBytes(400)).toBe("1KB");
    expect(formatBytes(12_345)).toBe("12KB");
    expect(formatBytes(1_500_000)).toBe("1.5MB");
    expect(formatBytes(500_000_000)).toBe("500MB");
    expect(formatBytes(5_000_000_000)).toBe("5GB");
    expect(formatBytes(2_500_000_000)).toBe("2.5GB");
  });
});
