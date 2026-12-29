import css from "./index.css?raw";

/** クラス名が指すトークンの、赤、緑、青の値（0〜255）。 */
export function rgbOf(classes: string, prefix: "bg" | "text") {
  // text-[13px]のような、色ではないものは飛ばす。
  const hex = classes
    .split(" ")
    .filter((each) => each.startsWith(`${prefix}-`))
    .map((each) => `--color-${each.slice(prefix.length + 1)}: #`)
    .map((token) => css.split(token)[1]?.slice(0, 6))
    .find(Boolean);
  if (!hex) throw new Error(`トークンがありません: ${classes}`);
  return [0, 2, 4].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  );
}

// WCAGの、明るさの比。
function luminance(rgb: number[]) {
  const [r = 0, g = 0, b = 0] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: number[], b: number[]) {
  const [dark = 0, light = 0] = [luminance(a), luminance(b)].sort(
    (x, y) => x - y,
  );
  return (light + 0.05) / (dark + 0.05);
}
