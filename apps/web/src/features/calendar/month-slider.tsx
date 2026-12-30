import type { YearMonth } from "@lifelog/contract";
import {
  type CSSProperties,
  type ReactNode,
  type TouchEvent,
  useRef,
  useState,
} from "react";
import { cn } from "../../lib/cn";
import { isZoomed, useZoomed } from "../../lib/use-zoomed";
import { type Direction, SLOP, swipeAxis, swipeDirection } from "./swipe";

// 画面の左端から始まる指の動きは、iOSの「戻る」に使われる。
const BACK_GESTURE_EDGE = 24;

type Start = {
  id: number;
  x: number;
  y: number;
  /** 横に動かし始めたとみなす、触れた所からの距離。ここを0として付いて動く。 */
  offset?: number;
};

type Slide = {
  /** 触れたときの月。 */
  month: YearMonth;
  /** 横にずらした距離。 */
  x: number;
  /** 離した後の、止まる位置へ動いている間か。 */
  settling?: boolean;
};

type Props = {
  month: YearMonth;
  /** 前後の月の表。表示できない月なら省略する。触れている間と、動いている間だけ描く。 */
  previous?: ReactNode;
  next?: ReactNode;
  onMove: (direction: Direction) => void;
  /** 動かさずに、上に重ねるもの。 */
  overlay?: ReactNode;
  /** 今の月の表。 */
  children: ReactNode;
};

/** 月の表を、指に付いて横に動かす。離すと、隣の月か元の月まで動く。 */
export function MonthSlider({
  month,
  previous,
  next,
  onMove,
  overlay,
  children,
}: Props) {
  const [slide, setSlide] = useState<Slide>();
  const start = useRef<Start>(undefined);
  // 2本以上の指で触れたら、すべて離すまでタップとして扱わない。
  const pinched = useRef(false);
  // 拡大中は、1本の指で画面をどの向きにも動かせるようにする。
  const zoomed = useZoomed();

  // 動いている間に月が元に戻っても、途中で止まらないように、月が変わったことを残す。
  if (slide && !slide.settling && slide.month !== month) {
    setSlide({ ...slide, settling: true });
  }

  const cancel = () => {
    start.current = undefined;
    setSlide((current) =>
      current?.x ? { ...current, settling: true } : undefined,
    );
  };

  // Pointer Eventsと違い、画面に触れている指の本数がそのたびにわかる。マウスでは起きない。
  const handlers = {
    onTouchStart({ touches }: TouchEvent) {
      const touch = touches[0];
      pinched.current = touches.length > 1;
      if (
        isZoomed() ||
        touches.length > 1 ||
        !touch ||
        touch.clientX < BACK_GESTURE_EDGE
      ) {
        cancel();
        return;
      }
      start.current = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
      };
      // 動き始めてから描くと最初の動きが遅れるので、触れたときに隣の月を描いておく。
      setSlide({ month, x: 0 });
    },
    onTouchMove({ touches }: TouchEvent) {
      const from = start.current;
      const touch = touches[0];
      if (!from || !touch) return;
      const x = touch.clientX - from.x;
      if (from.offset === undefined) {
        const axis = swipeAxis({ x, y: touch.clientY - from.y });
        if (axis === "y") cancel();
        if (axis !== "x") return;
        // 最初に大きく動いても、指から離れないようにする。
        from.offset = Math.sign(x) * SLOP;
      }
      const moved = x - from.offset;
      setSlide({
        month,
        x: (moved > 0 ? previous : next) ? moved : 0,
      });
    },
    onTouchEnd(event: TouchEvent) {
      const from = start.current;
      // clickを起こさず、下の日付を開かないようにする。
      if (pinched.current) event.preventDefault();
      const touch = event.changedTouches[0];
      if (
        !from ||
        isZoomed() ||
        event.touches.length > 0 ||
        touch?.identifier !== from.id
      ) {
        cancel();
        return;
      }
      const x = touch.clientX - from.x;
      const isSwipe =
        from.offset !== undefined ||
        swipeAxis({ x, y: touch.clientY - from.y }) === "x";
      const direction = isSwipe ? swipeDirection(x) : undefined;
      // 同じマスの中で離しても、clickを起こさない。表が動かないほど小さければ、タップとして扱う。
      if (from.offset !== undefined || direction) event.preventDefault();
      if (!direction || !(direction === "next" ? next : previous)) {
        cancel();
        return;
      }
      start.current = undefined;
      // 次の月が描かれるまで、離した位置に残す。
      onMove(direction);
    },
    onTouchCancel: cancel,
  };

  return (
    // 縦のスクロールと拡大はブラウザに任せ、横の動きを月の移動に使う。
    <div
      className={cn(
        "relative flex min-h-0 flex-1 flex-col overflow-hidden",
        zoomed ? "touch-manipulation" : "touch-pan-y touch-pinch-zoom",
      )}
      {...handlers}
    >
      <div
        className={cn(
          // ゆっくり動かすと、長押しとみなされて日付の文字が選ばれることがある。
          "relative flex min-h-0 flex-1 select-none flex-col",
          slide && "will-change-transform",
          slide?.settling &&
            // 終わったことがわかるように、動きを減らす設定でもアニメーションは残す。
            "animate-slide-back motion-reduce:[animation-duration:1ms]",
        )}
        style={slide && slideStyle(slide, month)}
        // iOSは、touchendを止めても、まれにclickを起こす。ずれた位置の日付を開かせない。
        onClickCapture={(event) => {
          if (slide?.x) event.stopPropagation();
        }}
        onAnimationEnd={() => setSlide(undefined)}
      >
        {children}
        {slide && (
          <>
            <Neighbor className="right-full shadow-[1px_0_var(--color-line)]">
              {previous}
            </Neighbor>
            <Neighbor className="left-full shadow-[-1px_0_var(--color-line)]">
              {next}
            </Neighbor>
          </>
        )}
      </div>
      {overlay}
    </div>
  );
}

function slideStyle({ month: from, x }: Slide, month: YearMonth) {
  // 月が変わると、今の月の表は、それまで隣にあった位置から動き始める。
  const width = from === month ? "0%" : month > from ? "100%" : "-100%";
  const transform = `translateX(calc(${width} + ${x}px))`;
  return { transform, "--slide-from": transform } as CSSProperties;
}

const Neighbor = ({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) => (
  <div
    aria-hidden="true"
    inert
    className={cn("absolute inset-y-0 flex w-full flex-col", className)}
  >
    {children}
  </div>
);
