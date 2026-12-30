import {
  type AccountBookEntry,
  type TransactionKind,
  totalsOf,
} from "@lifelog/contract";
import { compareText } from "../../lib/compare-text";

export type CategoryAmount = {
  kind: TransactionKind;
  category: AccountBookEntry["category"];
  amount: number;
};

/**
 * カテゴリごとの合計。支出、収入の順に、それぞれ金額の多い順に並べ、0円のものは含めない。
 * memberIdを省略すると全体。
 */
export function categoryBreakdown(
  entries: AccountBookEntry[],
  memberId?: string,
): CategoryAmount[] {
  // カテゴリは、支出と収入のどちらか一方にだけ使う。
  const byCategory = new Map(
    entries.map((entry) => [entry.category.id, entry]),
  );
  return [...byCategory.values()]
    .map(({ kind, category }) => {
      const same = entries.filter((entry) => entry.category.id === category.id);
      return { kind, category, amount: totalsOf(same, memberId)[kind] };
    })
    .filter(({ amount }) => amount > 0)
    .sort(
      (a, b) =>
        // expense、incomeの順になる。
        compareText(a.kind, b.kind) ||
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
