import { type LocalDate, toYearMonth, type YearMonth } from "@lifelog/contract";
import type { Ref } from "react";
import { cn } from "../../lib/cn";
import type { CalendarItem } from "./calendar-item";
import { layoutWeek } from "./week-lanes";

const TEXT =
  "overflow-hidden whitespace-nowrap px-1 text-[10px]/[15px] font-medium md:text-xs/[18px]";

// Tailwindが拾えるように、クラス名は組み立てずに書く。
const toneClasses: Record<CalendarItem["tone"], string> = {
  first: "bg-member-blue-soft text-member-blue",
  second: "bg-member-rose-soft text-member-rose",
  everyone: "bg-everyone-soft text-everyone",
};

type Props = {
  month: YearMonth;
  dates: LocalDate[];
  items: CalendarItem[];
  lanes: number;
  /** 段を並べる要素に付ける。 */
  ref?: Ref<HTMLDivElement>;
};

// 名前が帯の幅いっぱいに入るように、マスの中ではなく週に重ねて描く。
export function WeekItems({ month, dates, items, lanes, ref }: Props) {
  const { bars, hidden } = layoutWeek(items, dates[0] as LocalDate, lanes);
  const outside = (days: LocalDate[]) =>
    days.every((date) => toYearMonth(date) !== month);
  const counts = (className: string) =>
    dates.map((date, column) =>
      hidden[column] ? (
        <div
          key={date}
          data-testid="calendar-more"
          className={cn(
            TEXT,
            "text-sub",
            className,
            outside([date]) && "opacity-40",
          )}
          style={{ gridRow: Math.max(lanes, 1), gridColumn: column + 1 }}
        >
          +{hidden[column]}
        </div>
      ) : null,
    );

  return (
    <div className="relative overflow-hidden">
      {/* 日付の下から、マスの下の端まで。 */}
      <div
        ref={ref}
        className="absolute inset-x-0 top-[25px] bottom-0 grid auto-rows-[15px] grid-cols-7 gap-y-0.5 overflow-hidden md:top-[34px] md:auto-rows-[18px] md:gap-y-1"
      >
        {bars.map(
          ({
            item,
            lane,
            startColumn,
            span,
            continuesBefore,
            continuesAfter,
          }) => (
            <div
              key={item.key}
              data-testid="calendar-bar"
              className={cn(
                TEXT,
                "mx-[1.5px] rounded-[3px] md:mx-1",
                toneClasses[item.tone],
                // 続いている側は、端まで伸ばして丸めない。
                continuesBefore && "ml-0 rounded-l-none md:ml-0",
                continuesAfter && "mr-0 rounded-r-none md:mr-0",
                outside(dates.slice(startColumn, startColumn + span)) &&
                  "opacity-40",
              )}
              style={{
                gridRow: lane + 1,
                gridColumn: `${startColumn + 1} / span ${span}`,
              }}
            >
              {item.label}
            </div>
          ),
        )}
        {lanes > 0 && counts("mx-[1.5px] md:mx-1")}
      </div>
      {/* 横向きのスマホのように段が1つも入らない高さでは、日付の右に件数を出す。 */}
      {lanes === 0 && (
        <div className="absolute inset-x-0 top-[6px] grid grid-cols-7 md:top-2">
          {counts("ml-[calc(50%+10px)] justify-self-start px-0.5 md:ml-8")}
        </div>
      )}
    </div>
  );
}
