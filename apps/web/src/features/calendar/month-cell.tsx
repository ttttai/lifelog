import { holidayName, type LocalDate } from "@lifelog/contract";
import { useId } from "react";
import { cn } from "../../lib/cn";
import { monthDayLabel, weekdayName } from "../../lib/date-label";

type Props = {
  date: LocalDate;
  /** 0が日曜。 */
  weekday: number;
  inMonth: boolean;
  isToday: boolean;
  /** この日にあるものの名前。読み上げに使う。 */
  labels: string[];
  onPress: () => void;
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
  labels,
  onPress,
}: Props) {
  const labelsId = useId();
  const holiday = holidayName(date);
  const name = [
    `${monthDayLabel(date)} ${weekdayName(date)}曜日`,
    holiday,
    labels.length > 0 && `予定${labels.length}件`,
  ]
    .filter(Boolean)
    .join("、");

  return (
    <td title={holiday} className="relative border-t border-line p-0">
      {/* 中身の量でマスが広がらないように、マスの大きさから切り離す。 */}
      <button
        type="button"
        id={buttonId(date)}
        aria-label={name}
        aria-describedby={labels.length > 0 ? labelsId : undefined}
        aria-current={isToday ? "date" : undefined}
        onClick={onPress}
        className="absolute inset-0 flex cursor-pointer flex-col overflow-hidden pt-[3px] -outline-offset-2 focus-visible:outline-2 focus-visible:outline-link md:pt-[5px]"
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
        {labels.length > 0 && (
          <span id={labelsId} className="sr-only">
            {labels.join("、")}
          </span>
        )}
      </button>
    </td>
  );
}
