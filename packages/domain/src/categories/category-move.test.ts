import { expect, test } from "vitest";
import { canMoveRecords } from "./category-move";

const from = { id: "old", kind: "expense" } as const;
const to = { id: "food", kind: "expense", hidden: false } as const;

test("同じ種類の、表示中のほかのカテゴリに移せる", () => {
  expect(canMoveRecords(from, to)).toBe(true);
});

test.each([
  ["自分", { ...to, id: from.id }],
  ["ほかの種類", { ...to, kind: "income" as const }],
  ["非表示のカテゴリ", { ...to, hidden: true }],
])("%sには移せない", (_, target) => {
  expect(canMoveRecords(from, target)).toBe(false);
});

test.each([
  ["event", true],
  ["expense", false],
  ["income", false],
] as const)("カテゴリなしに移せるのは予定だけ（%s）", (kind, expected) => {
  expect(canMoveRecords({ id: "old", kind }, null)).toBe(expected);
});
