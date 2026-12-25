import type { CSSProperties } from "react";
import {
  isImageSource,
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
  type BackgroundImage,
} from "./model";

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

/** CSS for a slide's background image (the image only, no opacity).
 * Returns undefined when the slide has no usable image. Only sources that
 * pass the image rule reach a CSS url(), so stored data cannot inject CSS.
 * `scale` shrinks the tile size for previews drawn outside the 960×540
 * canvas coordinates. */
export function backgroundImageStyle(
  image: BackgroundImage | undefined,
  scale = 1,
): CSSProperties | undefined {
  if (!image || !isImageSource(image.src)) return undefined;
  const tile = image.layout === "tile";
  const size = clamp(image.tileSize ?? 160, TILE_SIZE_MIN, TILE_SIZE_MAX);
  return {
    backgroundImage: `url("${image.src}")`,
    backgroundPosition: "center",
    backgroundRepeat: tile ? "repeat" : "no-repeat",
    backgroundSize: tile
      ? `${size * scale}px auto`
      : image.layout === "contain"
        ? "contain"
        : "cover",
  };
}

export function backgroundOpacity(image: BackgroundImage): number {
  return Number.isFinite(image.opacity) ? clamp(image.opacity, 0, 1) : 1;
}

/** The background image layer, drawn over the slide's background colour
 * and under its objects. Shared by the editor canvas, the presentation,
 * printing and previews (they all draw slides through Canvas). */
export function SlideBackground({
  image,
  scale = 1,
}: {
  image: BackgroundImage | undefined;
  scale?: number;
}) {
  const style = backgroundImageStyle(image, scale);
  if (!image || !style) return null;
  return (
    <div
      className="slide-background-image"
      data-layout={image.layout}
      aria-hidden="true"
      style={{ ...style, opacity: backgroundOpacity(image) }}
    />
  );
}
