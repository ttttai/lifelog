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

test("丸は、決めた24色で塗る", () => {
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
    "ff8ac4",
    "facc15",
    "a3e635",
    "34dbb0",
    "38c8f5",
    "b197fc",
    "881337",
    "854d2b",
    "6b6a12",
    "14532d",
    "1e3a8a",
    "333333",
  ]);
});

test.each(bars)("帯の文字と背景の明るさの比は4.5以上: %s", (_, bar) => {
  expect(contrast(rgbOf(bar, "text"), rgbOf(bar, "bg"))).toBeGreaterThanOrEqual(
    4.5,
  );
});

test.each(CATEGORY_COLORS)("選んだ印と丸の明るさの比は3以上: %s", (color) => {
  const { dot, check } = categoryColors[color];
  const mark = check === "text-white" ? [255, 255, 255] : rgbOf(check, "text");
  expect(contrast(mark, rgbOf(dot, "bg"))).toBeGreaterThanOrEqual(3);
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
