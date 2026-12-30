import { expect, test } from "vitest";
import { swipeAxis, swipeDirection } from "./swipe";

test.each([
  ["左へ10px", { x: -10, y: 0 }, "x"],
  ["右へ10px", { x: 10, y: 0 }, "x"],
  ["わずかな動き", { x: 9, y: 9 }, undefined],
  ["斜め", { x: -60, y: 50 }, "y"],
  ["横が縦のちょうど1.5倍", { x: -60, y: 40 }, "y"],
  ["縦のスクロール", { x: -10, y: -200 }, "y"],
])("%sの動き始め", (_, move, axis) => {
  expect(swipeAxis(move)).toBe(axis);
});

test.each([
  [-50, "next"],
  [-49, undefined],
  [49, undefined],
  [50, "previous"],
])("横に%ipx動かして離したときの向き", (x, direction) => {
  expect(swipeDirection(x)).toBe(direction);
});
