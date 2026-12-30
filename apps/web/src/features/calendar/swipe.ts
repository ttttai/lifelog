type Point = { x: number; y: number };
export type Direction = "previous" | "next";

const MIN_DISTANCE = 50;
// これより小さい動きは、タップとして扱う。
export const SLOP = 10;
// 斜めの動きは、縦のスクロールのつもりかもしれないので数えない。
const MIN_RATIO = 1.5;

/** 指の動き始めが、横か縦か。まだ決められないほど小さければ、undefined。 */
export function swipeAxis({ x, y }: Point): "x" | "y" | undefined {
  if (Math.max(Math.abs(x), Math.abs(y)) < SLOP) return undefined;
  return Math.abs(x) > Math.abs(y) * MIN_RATIO ? "x" : "y";
}

/** 横に動かした距離から、離したときに移る向きを決める。足りなければ、undefined。 */
export function swipeDirection(x: number): Direction | undefined {
  if (Math.abs(x) < MIN_DISTANCE) return undefined;
  return x < 0 ? "next" : "previous";
}
