import type { YearMonth } from "@lifelog/contract";
import { monthLabel } from "../lib/date-label";
import { MonthArrow, monthButtonClass } from "./month-arrow";
import { SearchLink } from "./search-link";

type Props = {
  month: YearMonth;
  /** 省略すると、その先の月はない。 */
  onPrevious?: () => void;
  onNext?: () => void;
  onToday: () => void;
  /** 検索で最初に選んでおく種類。省略するとすべて。 */
  searchTarget?: "account-book";
};

export function MonthHeading({
  month,
  onPrevious,
  onNext,
  onToday,
  searchTarget,
}: Props) {
  return (
    <div className="flex min-w-0 flex-1 items-center">
      <MonthArrow direction="previous" onClick={onPrevious} />
      {/* 月が変わっても矢印が動かないように、幅を固定する。幅の狭いスマホでだけ縮める。 */}
      <h1
        aria-live="polite"
        className="w-[6.5em] min-w-0 whitespace-nowrap text-center text-[22px] font-bold tabular-nums"
      >
        {monthLabel(month)}
      </h1>
      <MonthArrow direction="next" onClick={onNext} />
      {/* 見た目とTabの順がそろうように、並べ替えずに、幅ごとの位置に置く。 */}
      <SearchLink target={searchTarget} className="ml-auto lg:hidden" />
      <button
        type="button"
        onClick={onToday}
        className={`${monthButtonClass} px-[8px] text-[13px] font-medium text-link max-[359px]:-mr-3 lg:ml-2`}
      >
        今日
      </button>
      <SearchLink target={searchTarget} className="max-lg:hidden" />
    </div>
  );
}
