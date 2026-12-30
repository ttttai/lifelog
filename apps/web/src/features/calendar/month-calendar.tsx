import {
  type LocalDate,
  monthGrid,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { monthLabel, WEEKDAYS } from "../../lib/date-label";
import type { DayTotal } from "../../lib/day-total";
import type { CalendarItem } from "./calendar-item";
import { MonthCell } from "./month-cell";
import { observeLanes } from "./observe-lanes";
import { WeekItems } from "./week-items";
import { compareItems } from "./week-lanes";

export type DayTotals = ReadonlyMap<LocalDate, DayTotal>;

type Props = {
  month: YearMonth;
  today: LocalDate;
  items: CalendarItem[];
  /** 日ごとの支出と収入。出さないときは省略する。 */
  dayTotals?: DayTotals;
  onDayPress: (date: LocalDate) => void;
};

// 置かれた場所の高さいっぱいに広がり、6週で等分する。
export function MonthCalendar({
  month,
  today,
  items,
  dayTotals,
  onDayPress,
}: Props) {
  const [lanes, setLanes] = useState(0);
  // 描くたびに測り直さないように、同じ関数を渡し続ける。
  const [measure] = useState(() => observeLanes(setLanes));
  const dates = monthGrid(month);
  const weeks = Array.from({ length: 6 }, (_, week) =>
    dates.slice(week * 7, (week + 1) * 7),
  );
  const sorted = [...items].sort(compareItems);

  return (
    <div className="relative min-h-0 flex-1 [--weekday-row:1.25rem] [container-type:size] md:[--weekday-row:1.5rem]">
      <table className="absolute inset-0 size-full table-fixed border-collapse">
        <caption className="sr-only">{monthLabel(month)}</caption>
        <thead>
          <tr className="h-(--weekday-row) text-[11px] md:text-xs">
            {WEEKDAYS.map((name, weekday) => (
              <th
                key={name}
                scope="col"
                className={cn(
                  "p-0 font-medium text-sub",
                  weekday === 0 && "text-danger",
                  weekday === 6 && "text-link",
                )}
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            // 高さがないと余りが曜日の行に配られる。割合のcalc()は行では
            // 無視されるので、置き場所の高さ（cqh）から求める。
            <tr
              key={week[0]}
              className="h-[calc((100cqh-var(--weekday-row))/6)]"
            >
              {week.map((date, weekday) => (
                <MonthCell
                  key={date}
                  date={date}
                  weekday={weekday}
                  inMonth={toYearMonth(date) === month}
                  isToday={date === today}
                  items={sorted.filter(
                    ({ startDate, endDate }) =>
                      startDate <= date && endDate >= date,
                  )}
                  total={dayTotals?.get(date)}
                  onPress={() => onDayPress(date)}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {/* マスの大きさに関わらないように、表の外に重ねる。名前の読み上げはマスで行い、
          スワイプとタップは下の表に届ける。 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-(--weekday-row) bottom-0 grid grid-rows-6 overflow-hidden"
      >
        {weeks.map((week, index) => (
          <WeekItems
            // 月が変わっても要素を使い回し、測り直しを減らす。
            // biome-ignore lint/suspicious/noArrayIndexKey: 週はいつも6つで、並べ替えない
            key={index}
            ref={index === 0 ? measure : undefined}
            month={month}
            dates={week}
            items={items}
            lanes={lanes}
          />
        ))}
      </div>
    </div>
  );
}
