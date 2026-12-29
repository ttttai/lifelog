import { CATEGORY_COLORS, type Category } from "@lifelog/contract";
import { expect, test } from "vitest";
import { newValues } from "./category-form-values";

const withColors = (colors: readonly Category["color"][]) =>
  colors.map(
    (color): Category => ({
      id: color,
      kind: "event",
      name: color,
      color,
      hidden: false,
    }),
  );

test("まだ使っていない色のうち、一番前を選ぶ", () => {
  expect(newValues([]).color).toBe("red");
  expect(newValues(withColors(["orange", "red", "lime"])).color).toBe("amber");
});

test("すべての色を使っていれば、一番前に戻る", () => {
  expect(newValues(withColors(CATEGORY_COLORS)).color).toBe("red");
});
