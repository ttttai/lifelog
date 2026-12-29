import { type TouchEvent, useRef, useSyncExternalStore } from "react";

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

// 拡大していなくても、倍率が1からわずかにずれることがある。
const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

function subscribeZoom(onChange: () => void) {
  window.visualViewport?.addEventListener("resize", onChange);
  return () => window.visualViewport?.removeEventListener("resize", onChange);
}

// Pointer Eventsと違い、画面に触れている指の本数がそのたびにわかる。マウスでは起きない。
export function useSwipe(onSwipe: (direction: Direction) => void) {
  const start = useRef<Point & { id: number }>(undefined);
  // 2本以上の指で触れたら、すべて離すまでタップとして扱わない。
  const pinched = useRef(false);
  const cancel = () => {
    start.current = undefined;
  };
  // 拡大中は、1本の指で画面をどの向きにも動かせるようにする。
  const zoomed = useSyncExternalStore(subscribeZoom, isZoomed);

  const handlers = {
    onTouchStart({ touches }: TouchEvent) {
      const touch = touches[0];
      pinched.current = touches.length > 1;
      start.current =
        !isZoomed() &&
        touches.length === 1 &&
        touch &&
        touch.clientX >= BACK_GESTURE_EDGE
          ? { id: touch.identifier, x: touch.clientX, y: touch.clientY }
          : undefined;
    },
    onTouchEnd(event: TouchEvent) {
      const from = start.current;
      cancel();
      // clickを起こさず、下の日付を開かないようにする。
      if (pinched.current) event.preventDefault();
      const touch = event.changedTouches[0];
      if (
        !from ||
        isZoomed() ||
        event.touches.length > 0 ||
        touch?.identifier !== from.id
      ) {
        return;
      }
      const direction = swipeDirection(from, {
        x: touch.clientX,
        y: touch.clientY,
      });
      if (!direction) return;
      // 同じマスの中で離しても、clickを起こさない。
      event.preventDefault();
      onSwipe(direction);
    },
    onTouchCancel: cancel,
  };

  return { zoomed, handlers };
}
