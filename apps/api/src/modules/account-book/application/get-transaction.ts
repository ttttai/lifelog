import type { Transaction } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TransactionRepository } from "./transaction-repository";

export async function getTransaction(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  transactionId: string,
): Promise<Transaction> {
  const transaction = await deps.transactions.find(access, transactionId);
  if (!transaction) throw new AppError("not_found");
  return transaction;
}
