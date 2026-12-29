import { CATEGORY_COLORS } from "@lifelog/contract";
import { expect, test } from "vitest";
import css from "../index.css?raw";
import { categoryColors, noCategoryColors } from "./category-colors";

/** クラス名が指すトークンの、赤、緑、青の値（0〜255）。 */
function rgbOf(classes: string, prefix: "bg" | "text") {
  const name = classes
    .split(" ")
    .find((each) => each.startsWith(`${prefix}-`))
    ?.slice(prefix.length + 1);
  const hex = css.match(new RegExp(`--color-${name}: #([0-9a-f]{6});`))?.[1];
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
function contrast(a: number[], b: number[]) {
  const [dark = 0, light = 0] = [luminance(a), luminance(b)].sort(
    (x, y) => x - y,
  );
  return (light + 0.05) / (dark + 0.05);
}

const distance = (a: number[], b: number[]) =>
  Math.hypot(...a.map((value, index) => value - (b[index] ?? 0)));

const bars = [
  ...CATEGORY_COLORS.map((color) => [color, categoryColors[color].bar]),
  ["none", noCategoryColors.bar],
] as [string, string][];

test("丸は、決めた12色で塗る", () => {
  expect(
    CATEGORY_COLORS.map((color) =>
      rgbOf(categoryColors[color].dot, "bg")
        .map((value) => value.toString(16).padStart(2, "0"))
        .join(""),
    ),
  ).toEqual([
    "dc2626",
    "ea580c",
    "d97706",
    "65a30d",
    "16a34a",
    "0d9488",
    "0284c7",
    "2563eb",
    "7c3aed",
    "c026d3",
    "db2777",
    "64748b",
  ]);
});

test.each(bars)("帯の文字と背景の明るさの比は4.5以上: %s", (_, bar) => {
  expect(contrast(rgbOf(bar, "text"), rgbOf(bar, "bg"))).toBeGreaterThanOrEqual(
    4.5,
  );
});

test("帯の背景は、カテゴリなしの灰色も含めて、どの2つも見分けられる", () => {
  for (const [name, bar] of bars) {
    for (const [other, otherBar] of bars) {
      if (name === other) continue;
      expect(
        distance(rgbOf(bar, "bg"), rgbOf(otherBar, "bg")),
        `${name}と${other}`,
      ).toBeGreaterThan(15);
    }
  }
});
