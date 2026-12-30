import { CATEGORY_COLORS } from "@lifelog/contract";
import { expect, test } from "vitest";
import { categoryColors, noCategoryColors } from "./category-colors";
import { eventColor } from "./event-color";

test("予定の色はカテゴリの色で、カテゴリがなければ灰色", () => {
  for (const color of CATEGORY_COLORS) {
    expect(eventColor({ name: "旅行", color })).toBe(categoryColors[color]);
  }
  expect(eventColor(null)).toBe(noCategoryColors);
});
