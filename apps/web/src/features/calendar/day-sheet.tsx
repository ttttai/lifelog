import type { LocalDate } from "@lifelog/contract";
import type { ReactNode } from "react";
import { Sheet } from "../../components/ui/sheet";
import { monthDayLabel, weekdayName } from "../../lib/date-label";
import { focusDay } from "./month-cell";

type Props = {
  date: LocalDate;
  onClose: () => void;
  /** 上から順に並べる、種類ごとのまとまり。 */
  children: ReactNode;
};

export function DaySheet({ date, onClose, children }: Props) {
  return (
    <Sheet
      title={`${monthDayLabel(date)}(${weekdayName(date)})`}
      onClose={onClose}
      // Safariは押したボタンにフォーカスを移さないので、日付から探して戻す。
      onReturnFocus={() => focusDay(date)}
    >
      <div className="flex flex-col gap-3 md:gap-3.5">{children}</div>
    </Sheet>
  );
}
