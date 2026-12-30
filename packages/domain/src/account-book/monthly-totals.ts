import type { YearMonth } from "../calendar/month-grid";
import { toYearMonth } from "../calendar/year-month";
import { totalsOf } from "./totals";

type Entry = Parameters<typeof totalsOf>[0][number] & { date: string };

export type Totals = { expense: number; income: number };

/** 全体か1人の、1か月の合計と収支。 */
export type MonthTotal = Totals & { month: YearMonth; balance: number };

export type MonthlyTotals = {
  month: YearMonth;
  all: Totals;
  /** 負担額と、受け取った額。 */
  members: (Totals & { memberId: string })[];
};

/** 今月までの、全体か1人の合計。これからの月は、固定費だけが出て紛らわしいので除く。 */
export const totalsUntil = (
  months: MonthlyTotals[],
  thisMonth: YearMonth,
  memberId?: string,
): MonthTotal[] =>
  months
    .filter(({ month }) => month <= thisMonth)
    .map(({ month, all, members }) => {
      const { expense, income } =
        memberId === undefined
          ? all
          : // 参加したばかりのメンバーは、読み直すまで入っていない。
            (members.find((member) => member.memberId === memberId) ?? {
              expense: 0,
              income: 0,
            });
      return { month, expense, income, balance: income - expense };
    });

export function sumTotals(totals: Totals[]): Totals & { balance: number } {
  const expense = totals.reduce((sum, each) => sum + each.expense, 0);
  const income = totals.reduce((sum, each) => sum + each.income, 0);
  return { expense, income, balance: income - expense };
}

/** その年の1月から12月までの、月ごとの合計。記録のない月は0円にする。 */
export function monthlyTotals(
  entries: Entry[],
  year: number,
  memberIds: string[],
): MonthlyTotals[] {
  const byMonth = Map.groupBy(entries, ({ date }) => toYearMonth(date));
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    const ofMonth = byMonth.get(month) ?? [];
    const totals = (memberId?: string): Totals => {
      const { expense, income } = totalsOf(ofMonth, memberId);
      return { expense, income };
    };
    return {
      month,
      all: totals(),
      members: memberIds.map((memberId) => ({ memberId, ...totals(memberId) })),
    };
  });
}
