import {
  CATEGORY_COLORS,
  type Category,
  type CategoryDraft,
} from "@lifelog/contract";

/** 色は、まだ使っていないものから選んでおく。すべて使っていれば、一番前の色にする。 */
export function newValues(categories: Category[]): CategoryDraft {
  const used = new Set(categories.map(({ color }) => color));
  return {
    name: "",
    color:
      CATEGORY_COLORS.find((color) => !used.has(color)) ?? CATEGORY_COLORS[0],
  };
}
