import { CATEGORY_COLORS } from "@lifelog/contract";
import { expect, test } from "vitest";
import { contrast, rgbOf } from "../test-colors";
import { categoryColors, noCategoryColors } from "./category-colors";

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
