import type { YearMonth } from "@lifelog/contract";

export const monthLabel = (month: YearMonth) =>
  `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

// 2回続けて押しても、画面が拡大しないようにする。
const BUTTON =
  "flex h-11 min-w-11 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-xl aria-disabled:cursor-default aria-disabled:opacity-30";

// 押せないときもフォーカスが外れないように、disabledではなくaria-disabledにする。
function Arrow({
  label,
  path,
  onClick,
}: {
  label: string;
  path: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={!onClick}
      onClick={onClick}
      className={BUTTON}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 10 16"
        className="h-4 w-2.5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

type Props = {
  month: YearMonth;
  /** 省略すると、その先の月はない。 */
  onPrevious?: () => void;
  onNext?: () => void;
  onToday: () => void;
};

export function MonthHeading({ month, onPrevious, onNext, onToday }: Props) {
  return (
    <div className="flex flex-1 items-center">
      <Arrow label="前の月" path="M8 2 2 8l6 6" onClick={onPrevious} />
      {/* 月が変わっても矢印が動かないように、幅を固定する。 */}
      <h1
        aria-live="polite"
        className="w-[6.5em] whitespace-nowrap text-center text-[22px] font-bold tabular-nums"
      >
        {monthLabel(month)}
      </h1>
      <Arrow label="次の月" path="m2 2 6 6-6 6" onClick={onNext} />
      <button
        type="button"
        onClick={onToday}
        className={`${BUTTON} ml-auto px-2 text-[13px] font-medium text-link lg:ml-2`}
      >
        今日
      </button>
    </div>
  );
}
