import {
  type LocalDate,
  monthGrid,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { MonthCell } from "./month-cell";
import { monthLabel } from "./month-heading";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

type Props = {
  month: YearMonth;
  today: LocalDate;
  renderDay: (date: LocalDate) => ReactNode;
};

// 置かれた場所の高さいっぱいに広がり、6週で等分する。
export function MonthCalendar({ month, today, renderDay }: Props) {
  const dates = monthGrid(month);
  const weeks = Array.from({ length: 6 }, (_, week) =>
    dates.slice(week * 7, (week + 1) * 7),
  );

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
                >
                  {renderDay(date)}
                </MonthCell>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
