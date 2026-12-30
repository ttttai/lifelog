import type { Share } from "./split";
import type { TransactionKind } from "./transaction-rules";

type Entry = {
  kind: TransactionKind;
  amount: number;
  /** 受け取った人。支出はnull。 */
  memberId: string | null;
  /** 収入は空。 */
  shares: Share[];
};

/** memberIdを省くと、全体の金額になる。 */
export function amountFor(entry: Entry, memberId?: string): number {
  if (memberId === undefined) return entry.amount;
  if (entry.kind === "income") {
    return entry.memberId === memberId ? entry.amount : 0;
  }
  // 保存した後に参加したメンバーの負担額はない。
  return entry.shares.find((share) => share.memberId === memberId)?.amount ?? 0;
}

/** memberIdを省くと、全体の合計になる。balanceは収入から支出を引いた額。 */
export function totalsOf(
  entries: Entry[],
  memberId?: string,
): { expense: number; income: number; balance: number } {
  const total = (kind: TransactionKind) =>
    entries
      .filter((entry) => entry.kind === kind)
      .reduce((sum, entry) => sum + amountFor(entry, memberId), 0);
  const expense = total("expense");
  const income = total("income");
  return { expense, income, balance: income - expense };
}
