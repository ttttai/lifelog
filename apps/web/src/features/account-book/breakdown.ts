import { type AccountBookEntry, amountFor } from "@lifelog/contract";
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
      amount: expenses
        .filter((entry) => entry.category.id === category.id)
        .reduce((sum, entry) => sum + amountFor(entry, memberId), 0),
    }))
    .filter(({ amount }) => amount > 0)
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        compareText(a.category.name, b.category.name) ||
        compareText(a.category.id, b.category.id),
    );
}

/** 合計に占める割合。残りがあるのに100%、金額があるのに0%とは出さない。 */
export function shareLabel(amount: number, total: number): string {
  const percent = (amount / total) * 100;
  if (percent < 1) return "1%未満";
  return `${amount < total ? Math.min(Math.round(percent), 99) : 100}%`;
}
