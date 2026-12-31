import type {
  AccountBookEntry,
  AccountBookResponse,
  LocalDate,
  Transaction,
} from "@lifelog/contract";
import { fixedCostEntries, sortByDate } from "@lifelog/domain";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";
import type { TransactionRepository } from "./transaction-repository";

export const toEntry = (transaction: Transaction): AccountBookEntry => ({
  source: { type: "transaction", id: transaction.id },
  kind: transaction.kind,
  date: transaction.date,
  amount: transaction.amount,
  memberId: transaction.kind === "income" ? transaction.memberId : null,
  category: { id: transaction.categoryId, ...transaction.category },
  splitMethod: transaction.kind === "expense" ? transaction.split.method : null,
  shares: transaction.shares,
  note: transaction.note,
});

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
  // 同じ日は、固定費、支出、収入の順になる。それぞれの中の順と、支出が収入より先に
  // なることは、listが返す順による。
  const entries = sortByDate([
    ...fixedCostEntries(fixedCosts, range),
    ...transactions.map(toEntry),
  ]);
  return { entries };
}
