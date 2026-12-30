import { type CSSProperties, type PointerEvent, useRef, useState } from "react";
import { type Box, dropIndex } from "./category-list";

// 指が画面の上下の端からこの範囲に入ると、画面を送る。
const EDGE_PX = 72;
const MAX_SCROLL_PX = 14;

/** 1コマで送る量。端に近いほど速い。 */
function scrollStep(y: number) {
  const above = EDGE_PX - y;
  const below = y - (window.innerHeight - EDGE_PX);
  const depth = Math.min(Math.max(above, below, 0) / EDGE_PX, 1);
  return Math.ceil(depth * MAX_SCROLL_PX) * (above > below ? -1 : 1);
}

type Drag<Row> = {
  /** 動かし始めたときの行。読み直しで変わっても、離すまでは並びを変えない。 */
  rows: Row[];
  from: number;
  to: number;
  offset: number;
  height: number;
};

/** 印を持って、行を上下に動かす。離すとonDropを、やめるとonCancelを呼ぶ。 */
export function useRowDrag<Row>({
  onStart,
  onDrop,
  onCancel,
}: {
  onStart: () => void;
  onDrop: (rows: Row[], from: number, to: number) => void;
  onCancel: () => void;
}) {
  const [drag, setDrag] = useState<Drag<Row>>();
  const active = useRef(false);

  const start = (
    event: PointerEvent<HTMLElement>,
    rows: Row[],
    from: number,
  ) => {
    const handle: HTMLElement = event.currentTarget;
    const list = handle.closest("ul");
    if (active.current || !event.isPrimary || event.button !== 0 || !list) {
      return;
    }
    const boxes: Box[] = [...list.children].map((row) =>
      row.getBoundingClientRect(),
    );
    const [own, first, last] = [boxes[from], boxes[0], boxes.at(-1)];
    if (!own || !first || !last) return;

    active.current = true;
    onStart();
    const { pointerId } = event;
    const [startY, startScroll] = [event.clientY, window.scrollY];
    let y = startY;
    let current = { offset: 0, to: from };
    const stop = new AbortController();
    const { signal } = stop;

    const update = () => {
      const moved = y - startY + window.scrollY - startScroll;
      // 一覧の外には出さない。
      const offset = Math.min(
        Math.max(moved, first.top - own.top),
        last.bottom - own.bottom,
      );
      if (offset === current.offset) return;
      current = { offset, to: dropIndex(boxes, from, offset) };
      setDrag({ rows, from, height: own.bottom - own.top, ...current });
    };
    const end = (dropped: boolean) => {
      if (signal.aborted) return;
      stop.abort();
      active.current = false;
      setDrag(undefined);
      if (!dropped) onCancel();
      else if (current.to !== from) onDrop(rows, from, current.to);
    };
    const tick = () => {
      if (signal.aborted) return;
      // 画面を離れた。
      if (!handle.isConnected) {
        end(false);
        return;
      }
      // つかんだだけでは送らない。
      const step = current.offset === 0 ? 0 : scrollStep(y);
      if (step !== 0) window.scrollBy(0, step);
      // 指を止めたまま画面が動いたときも、行を指に合わせる。
      update();
      requestAnimationFrame(tick);
    };

    const listen = (
      type:
        | "pointermove"
        | "pointerup"
        | "pointercancel"
        | "lostpointercapture",
      onEvent: (event: globalThis.PointerEvent) => void,
    ) =>
      handle.addEventListener(
        type,
        (event) => {
          if (event.pointerId === pointerId) onEvent(event);
        },
        { signal },
      );
    listen("pointermove", (event) => {
      y = event.clientY;
      update();
    });
    listen("pointerup", () => end(true));
    listen("pointercancel", () => end(false));
    listen("lostpointercapture", () => end(false));
    // Safariでは、ボタンを押してもフォーカスが移らない。
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        end(false);
      },
      { signal, capture: true },
    );
    // 外に出た後の動きも受け取る。
    handle.setPointerCapture(pointerId);
    setDrag({ rows, from, height: own.bottom - own.top, ...current });
    requestAnimationFrame(tick);
  };

  /** ほかの行は、入る場所を空ける。 */
  const styleOf = (index: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    const { from, to, offset, height } = drag;
    if (index === from) return { transform: `translateY(${offset}px)` };
    const shift =
      index > from && index <= to
        ? -height
        : index < from && index >= to
          ? height
          : 0;
    return { transform: `translateY(${shift}px)` };
  };

  return { /** 動かしている間だけある。 */ current: drag, start, styleOf };
}
