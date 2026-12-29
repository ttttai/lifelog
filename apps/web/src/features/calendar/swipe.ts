import { type TouchEvent, useRef } from "react";

type Point = { x: number; y: number };
type Direction = "previous" | "next";

const MIN_DISTANCE = 50;
// 斜めの動きは、縦のスクロールのつもりかもしれないので数えない。
const MIN_RATIO = 1.5;
// 画面の左端から始まる指の動きは、iOSの「戻る」に使われる。
const BACK_GESTURE_EDGE = 24;

export function swipeDirection(
  start: Point,
  end: Point,
): Direction | undefined {
  const x = end.x - start.x;
  const y = end.y - start.y;
  if (Math.abs(x) < MIN_DISTANCE || Math.abs(x) <= Math.abs(y) * MIN_RATIO) {
    return undefined;
  }
  return x < 0 ? "next" : "previous";
}

// Pointer Eventsと違い、画面に触れている指の本数がそのたびにわかる。マウスでは起きない。
export function useSwipe(onSwipe: (direction: Direction) => void) {
  const start = useRef<Point & { id: number }>(undefined);
  const cancel = () => {
    start.current = undefined;
  };

  return {
    onTouchStart({ touches }: TouchEvent) {
      const touch = touches[0];
      start.current =
        touches.length === 1 && touch && touch.clientX >= BACK_GESTURE_EDGE
          ? { id: touch.identifier, x: touch.clientX, y: touch.clientY }
          : undefined;
    },
    onTouchEnd(event: TouchEvent) {
      const from = start.current;
      cancel();
      const touch = event.changedTouches[0];
      if (!from || event.touches.length > 0 || touch?.identifier !== from.id) {
        return;
      }
      const direction = swipeDirection(from, {
        x: touch.clientX,
        y: touch.clientY,
      });
      // 指を大きく動かすとブラウザはclickを起こさないので、マスのタップとは重ならない。
      if (direction) onSwipe(direction);
    },
    onTouchCancel: cancel,
  };
}
