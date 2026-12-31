import type { TransactionKind } from "@lifelog/contract";
import { formatYen } from "../../lib/yen";
import type { SearchItem } from "./search-item";

/** 見つかった明細の件数と、支出と収入の合計。ないほうの合計は出さない。 */
export function SearchTotals({ items }: { items: SearchItem[] }) {
  const sum = (kind: TransactionKind) =>
    items.reduce(
      (total, { amount }) =>
        amount?.kind === kind ? total + amount.value : total,
      0,
    );
  const income = sum("income");
  const expense = sum("expense");
  return (
    <div
      data-testid="search-totals"
      className="mb-3 flex flex-wrap items-baseline justify-end gap-x-3 px-1 text-[13px]/4 font-bold tabular-nums"
    >
      <p className="mr-auto text-xs/4 text-sub">{items.length}件</p>
      {income > 0 && (
        <p className="text-income">収入の合計 {formatYen(income)}</p>
      )}
      {expense > 0 && (
        <p className="text-expense">支出の合計 {formatYen(expense)}</p>
      )}
    </div>
  );
}
