import type {
  AccountBookEntry,
  AccountBookResponse,
  LocalDate,
  Transaction,
} from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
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

export async function listAccountBook(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  range: { from: LocalDate; to: LocalDate },
): Promise<AccountBookResponse> {
  const transactions = await deps.transactions.list(access, range);
  return { entries: transactions.map(toEntry) };
}
