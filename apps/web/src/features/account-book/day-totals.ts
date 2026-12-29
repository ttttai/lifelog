import {
  type AccountBookEntry,
  type LocalDate,
  totalsOf,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";

type DayTotal = { expense: number; income: number };

/** 日ごとの合計。どちらも0円の日は含めない。memberIdを省略すると全体。 */
export function dayTotals(
  entries: AccountBookEntry[],
  memberId?: string,
): Map<LocalDate, DayTotal> {
  const byDate = new Map<LocalDate, AccountBookEntry[]>();
  for (const entry of entries) {
    const sameDay = byDate.get(entry.date);
    if (sameDay) sameDay.push(entry);
    else byDate.set(entry.date, [entry]);
  }
  const totals = new Map<LocalDate, DayTotal>();
  for (const [date, sameDay] of byDate) {
    const { expense, income } = totalsOf(sameDay, memberId);
    if (expense > 0 || income > 0) totals.set(date, { expense, income });
  }
  return totals;
}

/** その月の日付だけの合計。entriesには、前後の月の日付も入っている。 */
export const monthTotals = (
  entries: AccountBookEntry[],
  month: YearMonth,
  memberId?: string,
) =>
  totalsOf(
    entries.filter(({ date }) => toYearMonth(date) === month),
    memberId,
  );
