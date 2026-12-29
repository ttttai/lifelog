import { type PointerEvent, type RefObject, useRef } from "react";

const MIN_DISTANCE = 60;

/** 返したハンドラーを付けた所から下へ引くと、panelが付いて動き、離すと閉じる。 */
export function usePullDown(
  panel: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const start = useRef<{ id: number; y: number }>(undefined);
  const distance = (event: PointerEvent) =>
    start.current?.id === event.pointerId
      ? Math.max(0, event.clientY - start.current.y)
      : undefined;
  const reset = () => {
    start.current = undefined;
    if (!panel.current) return;
    panel.current.style.transform = "";
    delete panel.current.dataset.pulling;
  };

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const handle = event.currentTarget.querySelector("[data-pull-handle]");
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        // 中央に出す幅では、つまみがなく、引いて閉じることもない。
        !handle ||
        getComputedStyle(handle).display === "none" ||
        (event.target as Element).closest("button")
      ) {
        return;
      }
      start.current = { id: event.pointerId, y: event.clientY };
      // マウスでも、外に出た後の動きを受け取る。
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent) {
      const pulled = distance(event);
      if (pulled === undefined || !panel.current) return;
      panel.current.dataset.pulling = "";
      panel.current.style.transform = `translateY(${pulled}px)`;
    },
    onPointerUp(event: PointerEvent) {
      const pulled = distance(event);
      if (pulled === undefined) return;
      // 閉じるときは、消えるまで引いた位置に残す。
      if (pulled >= MIN_DISTANCE) onClose();
      else reset();
    },
    onPointerCancel(event: PointerEvent) {
      if (distance(event) !== undefined) reset();
    },
  };
}
