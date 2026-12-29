import type {
  AccountBookEntry,
  AccountBookResponse,
  LocalDate,
  Transaction,
} from "@lifelog/contract";
import { fixedCostEntries } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";
import type { TransactionRepository } from "./transaction-repository";

const toEntry = (transaction: Transaction): AccountBookEntry => ({
  source: { type: "transaction", id: transaction.id },
  kind: transaction.kind,
  date: transaction.date,
  amount: transaction.amount,
  memberId: transaction.memberId,
  category: { id: transaction.categoryId, ...transaction.category },
  splitMethod: transaction.kind === "expense" ? transaction.split.method : null,
  shares: transaction.shares,
  note: transaction.note,
});

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export async function listAccountBook(
  deps: {
    transactions: TransactionRepository;
    fixedCosts: FixedCostRepository;
  },
  access: GroupAccess,
  range: { from: LocalDate; to: LocalDate },
): Promise<AccountBookResponse> {
  const [transactions, fixedCosts] = await Promise.all([
    deps.transactions.list(access, range),
    deps.fixedCosts.list(access),
  ]);
  // 並べ替えても、同じ日の同じ種類の中の順は変わらない。固定費を先に置く。
  const entries = [
    ...fixedCostEntries(fixedCosts, range),
    ...transactions.map(toEntry),
  ].sort(
    (a, b) =>
      compare(a.date, b.date) ||
      // 文字の順で、expenseがincomeより先になる。
      compare(a.kind, b.kind),
  );
  return { entries };
}
