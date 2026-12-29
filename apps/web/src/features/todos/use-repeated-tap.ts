import { type MouseEvent, useRef } from "react";

const INTERVAL_MS = 400;
// 続けて押したときの、指やマウスのずれ。
const DISTANCE_PX = 24;

type Tap = { x: number; y: number; at: number };

/**
 * 押した行が消えたり移ったりすると、次の行が同じ場所に来るので、ダブルタップの2回目で
 * 次の行まで押してしまう。それを見分ける。
 */
export function useRepeatedTap() {
  const current = useRef<Tap>(undefined);
  const removed = useRef<Tap & { todoId: string }>(undefined);

  return {
    /** 一覧に付ける。チェックが変わる前に、押した場所を覚える。 */
    onClickCapture: ({ detail, clientX, clientY, timeStamp }: MouseEvent) => {
      // キーボードで押したときは0になる。
      current.current =
        detail > 0 ? { x: clientX, y: clientY, at: timeStamp } : undefined;
    },
    /** 行が消えるか移る操作をしたら呼ぶ。 */
    remember: (todoId: string) => {
      removed.current = current.current && { ...current.current, todoId };
    },
    isRepeated: (todoId: string) => {
      const [tap, before] = [current.current, removed.current];
      return (
        tap !== undefined &&
        before !== undefined &&
        before.todoId !== todoId &&
        tap.at - before.at < INTERVAL_MS &&
        Math.abs(tap.x - before.x) <= DISTANCE_PX &&
        Math.abs(tap.y - before.y) <= DISTANCE_PX
      );
    },
  };
}
