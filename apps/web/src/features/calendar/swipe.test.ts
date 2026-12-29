import { expect, test } from "vitest";
import { swipeDirection } from "./swipe";

test.each([
  ["左へ60px", { x: 200, y: 300 }, { x: 140, y: 300 }, "next"],
  ["右へ60px", { x: 140, y: 300 }, { x: 200, y: 300 }, "previous"],
  ["左へ50px", { x: 200, y: 300 }, { x: 150, y: 300 }, "next"],
  ["左へ49px", { x: 200, y: 300 }, { x: 151, y: 300 }, undefined],
  ["斜め", { x: 200, y: 300 }, { x: 140, y: 350 }, undefined],
  ["横が縦のちょうど1.5倍", { x: 200, y: 300 }, { x: 140, y: 340 }, undefined],
  ["縦のスクロール", { x: 200, y: 300 }, { x: 190, y: 100 }, undefined],
])("%sのスワイプの向き", (_, start, end, direction) => {
  expect(swipeDirection(start, end)).toBe(direction);
});
