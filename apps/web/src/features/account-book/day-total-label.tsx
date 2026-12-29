import type { DayTotal } from "../../lib/day-total";
import { formatYen } from "../../lib/yen";

type Props = { total: DayTotal };

/** 1日の詳細の、日付の右に出す合計。両方あっても、日付の1行の高さに収める。 */
export function DayTotalLabel({ total }: Props) {
  return (
    <div className="text-right text-[13px]/4 font-bold whitespace-nowrap tabular-nums">
      {total.expense > 0 && (
        <p className="text-expense">支出 {formatYen(total.expense)}</p>
      )}
      {total.income > 0 && (
        <p className="text-income">収入 {formatYen(total.income)}</p>
      )}
    </div>
  );
}
