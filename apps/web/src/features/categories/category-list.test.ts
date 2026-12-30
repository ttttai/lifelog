import type { Category } from "@lifelog/contract";
import { expect, test } from "vitest";
import { applyChange, dropIndex, moveShown } from "./category-list";

const category = (id: string, hidden = false): Category => ({
  id,
  kind: "event",
  name: id,
  color: "red",
  hidden,
});
const ids = (categories: Category[]) => categories.map(({ id }) => id).join("");

const list = [
  category("a"),
  category("x", true),
  category("b"),
  category("c"),
  category("y", true),
];

test.each([
  [0, 2, "bxcay"],
  [2, 0, "cxaby"],
  [0, 1, "bxacy"],
  [1, 1, "axbcy"],
])(
  "%i番目を%i番目に移しても、非表示のものの場所は変わらない",
  (from, to, expected) => {
    expect(ids(moveShown(list, from, to))).toBe(expected);
  },
);

test("並び替えに含まれないものは、後ろに残す", () => {
  const moved = applyChange(list, {
    type: "order",
    categoryIds: ["c", "deleted", "a", "x", "y"],
  });
  expect(ids(moved)).toBe("caxyb");
});

test("表示と非表示は、その1件だけが変わる", () => {
  const changed = applyChange(list, {
    type: "visibility",
    categoryId: "b",
    hidden: true,
  });
  expect(changed.filter(({ hidden }) => hidden).map(({ id }) => id)).toEqual([
    "x",
    "b",
    "y",
  ]);
});

// 2つ目だけ、名前が折り返して高い。
const rows = [
  { top: 0, bottom: 50 },
  { top: 50, bottom: 150 },
  { top: 150, bottom: 200 },
];

test.each([
  ["動かさない", 0, 0, 0],
  ["次の行の真ん中の手前", 0, 49, 0],
  ["次の行の真ん中を越えた", 0, 51, 1],
  ["一番下", 0, 150, 2],
  ["上の行の真ん中の手前", 2, -49, 2],
  ["上の行の真ん中を越えた", 2, -51, 1],
  ["一番上", 2, -150, 0],
])("%s: %i番目を%ipx動かすと、%i番目に入る", (_, from, offset, expected) => {
  expect(dropIndex(rows, from, offset)).toBe(expected);
});
