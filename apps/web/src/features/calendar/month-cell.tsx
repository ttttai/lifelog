import { holidayName, type LocalDate } from "@lifelog/contract";
import { cn } from "../../lib/cn";

type Props = {
  date: LocalDate;
  /** 0が日曜。 */
  weekday: number;
  inMonth: boolean;
  isToday: boolean;
  /** この日にあるものの名前。読み上げに使う。 */
  labels: string[];
};

export function MonthCell({ date, weekday, inMonth, isToday, labels }: Props) {
  const holiday = holidayName(date);

  return (
    <td title={holiday} className="relative border-t border-line p-0">
      {/* 中身の量でマスが広がらないように、マスの大きさから切り離す。 */}
      <div className="absolute inset-0 flex flex-col overflow-hidden pt-[3px] md:pt-[5px]">
        <time
          dateTime={date}
          aria-current={isToday ? "date" : undefined}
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
        {holiday && <span className="sr-only">{holiday}</span>}
        {labels.length > 0 && (
          <span className="sr-only">{labels.join("、")}</span>
        )}
      </div>
    </td>
  );
}
