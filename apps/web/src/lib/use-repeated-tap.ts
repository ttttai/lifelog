import { type MouseEvent, useRef } from "react";

const INTERVAL_MS = 400;
// 続けて押したときの、指やマウスのずれ。
const DISTANCE_PX = 24;

type Tap = { x: number; y: number; at: number };

// キーボードで押したときは、detailが0になる。
const tapOf = ({
  detail,
  clientX,
  clientY,
  timeStamp,
}: Pick<globalThis.MouseEvent, "detail" | "clientX" | "clientY" | "timeStamp">):
  | Tap
  | undefined =>
  detail > 0 ? { x: clientX, y: clientY, at: timeStamp } : undefined;

const isSamePlace = (tap: Tap | undefined, before: Tap | undefined) =>
  tap !== undefined &&
  before !== undefined &&
  tap.at - before.at < INTERVAL_MS &&
  Math.abs(tap.x - before.x) <= DISTANCE_PX &&
  Math.abs(tap.y - before.y) <= DISTANCE_PX;

/**
 * 重ねて出したものを消すボタンで呼ぶ。下にあるものが同じ場所に出てくるので、
 * ダブルタップの2回目を、何にも届けない。フォーカスはclickより前のmousedownで移り、
 * 入力欄や選択欄はそこで開くので、それも止める。
 */
export function ignoreRepeatedTap(event: MouseEvent) {
  let before = tapOf(event);
  if (!before) return;
  const ignore = (next: globalThis.MouseEvent) => {
    const tap = tapOf(next);
    if (isSamePlace(tap, before)) {
      before = tap;
      next.preventDefault();
      next.stopPropagation();
      return;
    }
    window.removeEventListener("mousedown", ignore, true);
    window.removeEventListener("click", ignore, true);
  };
  window.addEventListener("mousedown", ignore, true);
  window.addEventListener("click", ignore, true);
}

/**
 * 押した行が消えたり移ったりすると、次の行が同じ場所に来るので、ダブルタップの2回目で
 * 次の行まで押してしまう。それを見分ける。
 */
export function useRepeatedTap() {
  const current = useRef<Tap>(undefined);
  const removed = useRef<Tap & { id: string }>(undefined);

  return {
    /** 一覧に付ける。チェックが変わる前に、押した場所を覚える。 */
    onClickCapture: (event: MouseEvent) => {
      current.current = tapOf(event);
    },
    /** 行が消えるか移る操作をしたら呼ぶ。 */
    remember: (id: string) => {
      removed.current = current.current && { ...current.current, id };
    },
    isRepeated: (id: string) => {
      const [tap, before] = [current.current, removed.current];
      const repeated = before?.id !== id && isSamePlace(tap, before);
      // 3回以上続けて押したときも、最後に押したときから数える。
      if (repeated && tap && before)
        removed.current = { ...before, at: tap.at };
      return repeated;
    },
  };
}
