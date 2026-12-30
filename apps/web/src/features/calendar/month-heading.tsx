import type { YearMonth } from "@lifelog/contract";
import { MonthArrow, monthButtonClass } from "../../components/month-arrow";
import { monthLabel } from "../../lib/date-label";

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
      <MonthArrow direction="previous" onClick={onPrevious} />
      {/* 月が変わっても矢印が動かないように、幅を固定する。 */}
      <h1
        aria-live="polite"
        className="w-[6.5em] whitespace-nowrap text-center text-[22px] font-bold tabular-nums"
      >
        {monthLabel(month)}
      </h1>
      <MonthArrow direction="next" onClick={onNext} />
      <button
        type="button"
        onClick={onToday}
        className={`${monthButtonClass} ml-auto px-2 text-[13px] font-medium text-link lg:ml-2`}
      >
        今日
      </button>
    </div>
  );
}
