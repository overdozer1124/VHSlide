import { useRef } from "react";
import {
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
  type BackgroundImage,
  type BackgroundLayout,
} from "./model";
import { backgroundImageStyle } from "./SlideBackground";

const layouts: { value: BackgroundLayout; label: string }[] = [
  { value: "contain", label: "全体を表示" },
  { value: "cover", label: "枠いっぱい" },
  { value: "tile", label: "並べる" },
];

/** "背景の画像" in the slide appearance panel (1.1.0). Choosing a file is
 * handed to the app's image path (checks, cloud asset upload); the other
 * settings edit the slide's backgroundImage directly. */
export function BackgroundImageControls({
  image,
  disabled,
  onChoose,
  onChange,
}: {
  image: BackgroundImage | undefined;
  disabled: boolean;
  onChoose: (file: File) => void;
  onChange: (image: BackgroundImage | undefined) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const tileSize = image?.tileSize ?? 160;
  return (
    <section className="background-image-controls" aria-label="背景の画像">
      <h3>背景の画像</h3>
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        aria-label="背景の画像ファイル"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) onChoose(chosen);
        }}
      />
      {!image ? (
        <button
          type="button"
          className="button outline"
          disabled={disabled}
          onClick={() => file.current?.click()}
        >
          画像を選ぶ
        </button>
      ) : (
        <>
          <div
            className="background-image-preview"
            role="img"
            aria-label="背景の画像の見本"
          >
            <div
              style={{
                ...backgroundImageStyle(image, 0.25),
                opacity: image.opacity,
              }}
            />
          </div>
          <div
            className="background-layout-buttons"
            role="group"
            aria-label="画像の並べ方"
          >
            {layouts.map((layout) => (
              <button
                key={layout.value}
                type="button"
                disabled={disabled}
                aria-pressed={image.layout === layout.value}
                onClick={() =>
                  onChange({
                    ...image,
                    layout: layout.value,
                    ...(layout.value === "tile" ? { tileSize } : {}),
                  })
                }
              >
                {layout.label}
              </button>
            ))}
          </div>
          <label className="background-range">
            <span>
              画像の濃さ <output>{Math.round(image.opacity * 100)}%</output>
            </span>
            <input
              type="range"
              aria-label="画像の濃さ"
              min={0}
              max={100}
              step={1}
              disabled={disabled}
              value={Math.round(image.opacity * 100)}
              onChange={(event) =>
                onChange({
                  ...image,
                  opacity: Math.min(
                    1,
                    Math.max(0, Number(event.target.value) / 100),
                  ),
                })
              }
            />
          </label>
          {image.layout === "tile" && (
            <label className="background-range">
              <span>
                並べる大きさ <output>{tileSize}</output>
              </span>
              <input
                type="range"
                aria-label="並べる大きさ"
                min={TILE_SIZE_MIN}
                max={TILE_SIZE_MAX}
                step={10}
                disabled={disabled}
                value={tileSize}
                onChange={(event) =>
                  onChange({
                    ...image,
                    tileSize: Math.min(
                      TILE_SIZE_MAX,
                      Math.max(TILE_SIZE_MIN, Number(event.target.value)),
                    ),
                  })
                }
              />
            </label>
          )}
          <div className="background-image-actions">
            <button
              type="button"
              className="button outline"
              disabled={disabled}
              onClick={() => file.current?.click()}
            >
              画像を変える
            </button>
            <button
              type="button"
              className="button outline"
              disabled={disabled}
              onClick={() => onChange(undefined)}
            >
              画像を外す
            </button>
          </div>
        </>
      )}
    </section>
  );
}
