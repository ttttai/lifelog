import { holidayName, type LocalDate } from "@lifelog/contract";
import { type RefCallback, useId } from "react";
import { cn } from "../../lib/cn";
import { monthDayLabel, weekdayName } from "../../lib/date-label";
import type { DayTotal } from "../../lib/day-total";
import { formatYen } from "../../lib/yen";
import type { CalendarItem } from "./calendar-item";
import { DayAmounts } from "./day-amounts";

type Props = {
  date: LocalDate;
  /** 0が日曜。 */
  weekday: number;
  inMonth: boolean;
  isToday: boolean;
  /** この日にあるもの。読み上げに使う。 */
  items: CalendarItem[];
  /** この日の支出と収入。なければ省略する。 */
  total?: DayTotal;
  /** Tabで止まるマスだけに渡す。 */
  stopRef?: RefCallback<HTMLButtonElement>;
  onFocus: () => void;
  /** 省略すると、見るだけのマスになる。 */
  onPress?: () => void;
};

const buttonId = (date: LocalDate) => `day-${date}`;

/** 表に出ていない日付なら、何もしない。 */
export const focusDay = (date: LocalDate) =>
  document.getElementById(buttonId(date))?.focus({ preventScroll: true });

export function MonthCell({
  date,
  weekday,
  inMonth,
  isToday,
  items,
  total,
  stopRef,
  onFocus,
  onPress,
}: Props) {
  const labelsId = useId();
  const holiday = holidayName(date);
  const todoCount = items.filter(({ checkbox }) => checkbox).length;
  const eventCount = items.length - todoCount;
  const name = [
    `${monthDayLabel(date)} ${weekdayName(date)}曜日`,
    holiday,
    eventCount > 0 && `予定${eventCount}件`,
    todoCount > 0 && `Todo${todoCount}件`,
    total && total.expense > 0 && `支出${formatYen(total.expense)}`,
    total && total.income > 0 && `収入${formatYen(total.income)}`,
  ]
    .filter(Boolean)
    .join("、");

  return (
    <td title={holiday} className="relative border-t border-line p-0">
      {/* 中身の量でマスが広がらないように、マスの大きさから切り離す。
          フォーカスの枠が帯で途切れないように、枠が出ている間は帯より上に描く。 */}
      <button
        ref={stopRef}
        type="button"
        // 隣の月の表にも同じ日があるので、見るだけのマスには付けない。
        id={onPress && buttonId(date)}
        aria-label={name}
        aria-describedby={items.length > 0 ? labelsId : undefined}
        aria-current={isToday ? "date" : undefined}
        tabIndex={stopRef ? 0 : -1}
        onFocus={onFocus}
        onClick={onPress}
        className="absolute inset-0 flex cursor-pointer flex-col overflow-hidden pt-[3px] -outline-offset-2 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-link md:pt-[5px]"
      >
        <time
          dateTime={date}
          className={cn(
            "flex size-[19px] shrink-0 items-center justify-center self-center rounded-full text-xs font-medium md:ml-1.5 md:size-6 md:self-start md:text-[13px]",
            // 祝日は土曜でも赤にする。
            holiday || weekday === 0
              ? "text-danger"
              : weekday === 6 && "text-link",
            isToday ? "bg-ink text-white" : !inMonth && "opacity-35",
          )}
        >
          {Number(date.slice(8))}
        </time>
        {total && <DayAmounts {...total} faint={!inMonth} />}
        {items.length > 0 && (
          <span id={labelsId} className="sr-only">
            {items
              .map(({ label, checkbox }) =>
                checkbox === "done" ? `${label}（完了）` : label,
              )
              .join("、")}
          </span>
        )}
      </button>
    </td>
  );
}
