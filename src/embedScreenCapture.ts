import { canvasToEmbedPoster } from "./embedPoster";

/**
 * Capturing the visible screen of an embedded app as its poster.
 *
 * Apps that cannot send their own snapshot (no bridge script, or a
 * screen the teacher arranged by hand) get their map thumbnail
 * this way: the teacher shares this tab via getDisplayMedia, the
 * frame is cropped to the embed element's on-screen rectangle and
 * the crop goes through the same poster encoding as a picked
 * image (embedPoster), so no new storage shape is introduced.
 *
 * Cropping prefers the Region Capture API (CropTarget); browsers
 * without it fall back to mapping the element's viewport rectangle
 * onto the captured frame's pixels.
 */

export function screenCaptureSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getDisplayMedia === "function"
  );
}

export type CaptureRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type CaptureCrop = { sx: number; sy: number; sw: number; sh: number };

/**
 * Map an element's viewport rectangle (CSS pixels) onto the
 * captured tab frame (device pixels). The frame shows exactly the
 * viewport, so one scale factor per axis covers devicePixelRatio
 * and browser zoom. The result is clamped to the frame; a rect
 * that lands (almost) fully outside returns null.
 */
export function computeCaptureCrop(
  rect: CaptureRect,
  frame: { width: number; height: number },
  viewport: { width: number; height: number },
): CaptureCrop | null {
  if (
    !(rect.width > 0) ||
    !(rect.height > 0) ||
    !(frame.width > 0) ||
    !(frame.height > 0) ||
    !(viewport.width > 0) ||
    !(viewport.height > 0)
  )
    return null;
  const scaleX = frame.width / viewport.width;
  const scaleY = frame.height / viewport.height;
  const sx = Math.max(0, Math.floor(rect.left * scaleX));
  const sy = Math.max(0, Math.floor(rect.top * scaleY));
  const ex = Math.min(frame.width, Math.ceil((rect.left + rect.width) * scaleX));
  const ey = Math.min(
    frame.height,
    Math.ceil((rect.top + rect.height) * scaleY),
  );
  if (ex - sx < 8 || ey - sy < 8) return null;
  return { sx, sy, sw: ex - sx, sh: ey - sy };
}

type CropTargetLike = { fromElement: (el: Element) => Promise<unknown> };
type CroppableTrack = MediaStreamTrack & {
  cropTo?: (target: unknown) => Promise<void>;
};

async function waitForFrame(video: HTMLVideoElement): Promise<void> {
  const deadline = Date.now() + 4000;
  while (video.readyState < 2 || !video.videoWidth) {
    if (Date.now() > deadline)
      throw new Error("画面の映像を取得できませんでした。");
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  // Let one more frame land so the grab is not a black first frame.
  await new Promise((resolve) => setTimeout(resolve, 120));
}

/**
 * Share this tab, crop the frame to `target`'s rectangle and
 * return the poster data URL. Editor overlays (the embed shield,
 * selection handles, …) are hidden for the duration via the
 * `embed-screen-capturing` class on <html>; the caller is expected
 * to have the app visible (operating state) on the current page.
 */
export async function captureEmbedScreenPoster(
  target: HTMLElement,
): Promise<string> {
  if (!screenCaptureSupported())
    throw new Error("このブラウザでは画面の撮影に対応していません。");
  const root = document.documentElement;
  root.classList.add("embed-screen-capturing");
  let stream: MediaStream | undefined;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
      // Bias the picker to this tab; the crop math assumes the
      // shared surface is the tab this page lives in.
      preferCurrentTab: true,
      selfBrowserSurface: "include",
      surfaceSwitching: "exclude",
    } as DisplayMediaStreamOptions);
    const track = stream.getVideoTracks()[0] as CroppableTrack | undefined;
    if (!track) throw new Error("画面を取得できませんでした。");
    const surface = (
      track.getSettings?.() as { displaySurface?: string } | undefined
    )?.displaySurface;
    if (surface && surface !== "browser")
      throw new Error(
        "選んだ画面ではアプリの位置が分かりません。「このタブ」を選んでください。",
      );
    // Region Capture: let the browser crop the track to the
    // element before any frame is read. When it is unavailable or
    // fails, fall back to cropping the full frame by rectangle.
    let croppedByBrowser = false;
    const cropTargetCtor = (
      window as unknown as { CropTarget?: CropTargetLike }
    ).CropTarget;
    if (cropTargetCtor && typeof track.cropTo === "function") {
      try {
        const cropTarget = await cropTargetCtor.fromElement(target);
        await track.cropTo(cropTarget);
        croppedByBrowser = true;
      } catch {
        croppedByBrowser = false;
      }
    }
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    // play() can stall without ever settling (a backgrounded tab, a
    // stream whose first frame is late); waitForFrame below polls
    // the real readiness with its own deadline, so only nudge
    // playback here and move on either way.
    await Promise.race([
      video.play().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
    await waitForFrame(video);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("画像を変換できませんでした。");
    if (croppedByBrowser) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
    } else {
      const rect = target.getBoundingClientRect();
      const crop = computeCaptureCrop(
        {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        { width: video.videoWidth, height: video.videoHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      if (!crop)
        throw new Error(
          "アプリが画面に見えていません。アプリが見える状態で撮影してください。",
        );
      canvas.width = crop.sw;
      canvas.height = crop.sh;
      ctx.drawImage(
        video,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        0,
        0,
        crop.sw,
        crop.sh,
      );
    }
    return canvasToEmbedPoster(canvas);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotAllowedError")
      throw new Error("画面の共有が許可されませんでした。");
    throw error;
  } finally {
    stream?.getTracks().forEach((t) => t.stop());
    root.classList.remove("embed-screen-capturing");
  }
}
