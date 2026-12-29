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
  /** 中身を動かさずに、下の操作の上に重ねて出す知らせ。 */
  notice?: ReactNode;
  footer: ReactNode;
};

export function DaySheet({ date, onClose, children, notice, footer }: Props) {
  return (
    <Sheet
      title={`${monthDayLabel(date)}(${weekdayName(date)})`}
      onClose={onClose}
      notice={notice}
      footer={footer}
      // Safariは押したボタンにフォーカスを移さないので、日付から探して戻す。
      onReturnFocus={() => focusDay(date)}
    >
      <div className="flex flex-col gap-3 md:gap-3.5">{children}</div>
    </Sheet>
  );
}
