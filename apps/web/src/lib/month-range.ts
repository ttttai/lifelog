import {
  addMonths,
  type LocalDate,
  monthGrid,
  parseYearMonth,
  type YearMonth,
} from "@lifelog/contract";

/** カレンダーの1か月の表に出る、最初の日と最後の日。 */
export function gridRange(month: YearMonth): {
  from: LocalDate;
  to: LocalDate;
} {
  const dates = monthGrid(month);
  return { from: dates[0] as LocalDate, to: dates.at(-1) as LocalDate };
}

/** 先に読んでおく、前後の月。表示できない月の代わりに今の月を渡すと、何も増えない。 */
export const neighborMonths = (month: YearMonth): [YearMonth, YearMonth] => [
  parseYearMonth(addMonths(month, -1)) ?? month,
  parseYearMonth(addMonths(month, 1)) ?? month,
];
