import { describe, expect, it } from "vitest";
import {
  computeCaptureCrop,
  screenCaptureSupported,
} from "./embedScreenCapture";

describe("computeCaptureCrop", () => {
  const frame = { width: 1280, height: 720 };
  const viewport = { width: 1280, height: 720 };

  it("maps a rect 1:1 when frame and viewport match", () => {
    expect(
      computeCaptureCrop(
        { left: 100, top: 50, width: 400, height: 300 },
        frame,
        viewport,
      ),
    ).toEqual({ sx: 100, sy: 50, sw: 400, sh: 300 });
  });

  it("scales by the frame/viewport ratio (devicePixelRatio 2)", () => {
    expect(
      computeCaptureCrop(
        { left: 100, top: 50, width: 400, height: 300 },
        { width: 2560, height: 1440 },
        viewport,
      ),
    ).toEqual({ sx: 200, sy: 100, sw: 800, sh: 600 });
  });

  it("clamps a rect that sticks out of the frame", () => {
    expect(
      computeCaptureCrop(
        { left: -40, top: 700, width: 200, height: 100 },
        frame,
        viewport,
      ),
    ).toEqual({ sx: 0, sy: 700, sw: 160, sh: 20 });
  });

  it("returns null when the rect is outside the frame", () => {
    expect(
      computeCaptureCrop(
        { left: 2000, top: 0, width: 200, height: 100 },
        frame,
        viewport,
      ),
    ).toBeNull();
    expect(
      computeCaptureCrop(
        { left: 0, top: -300, width: 200, height: 100 },
        frame,
        viewport,
      ),
    ).toBeNull();
  });

  it("returns null for empty inputs", () => {
    expect(
      computeCaptureCrop({ left: 0, top: 0, width: 0, height: 10 }, frame, viewport),
    ).toBeNull();
    expect(
      computeCaptureCrop(
        { left: 0, top: 0, width: 10, height: 10 },
        { width: 0, height: 0 },
        viewport,
      ),
    ).toBeNull();
  });
});

describe("screenCaptureSupported", () => {
  it("is false where mediaDevices is unavailable (test runtime)", () => {
    expect(screenCaptureSupported()).toBe(false);
  });
});
