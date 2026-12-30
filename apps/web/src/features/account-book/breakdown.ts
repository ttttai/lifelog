import { type AccountBookEntry, totalsOf } from "@lifelog/contract";
import { compareText } from "../../lib/compare-text";

export type CategoryAmount = {
  category: AccountBookEntry["category"];
  amount: number;
};

/**
 * カテゴリごとの支出の合計。金額の多い順に並べ、0円のものは含めない。
 * memberIdを省略すると全体。
 */
export function expenseBreakdown(
  entries: AccountBookEntry[],
  memberId?: string,
): CategoryAmount[] {
  const expenses = entries.filter(({ kind }) => kind === "expense");
  const categories = new Map(
    expenses.map(({ category }) => [category.id, category]),
  );
  return [...categories.values()]
    .map((category) => ({
      category,
      amount: totalsOf(
        expenses.filter((entry) => entry.category.id === category.id),
        memberId,
      ).expense,
    }))
    .filter(({ amount }) => amount > 0)
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        compareText(a.category.name, b.category.name) ||
        compareText(a.category.id, b.category.id),
    );
}
