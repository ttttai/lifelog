import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TransactionRepository } from "./transaction-repository";

export async function deleteTransaction(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  transactionId: string,
): Promise<void> {
  if (!(await deps.transactions.delete(access, transactionId))) {
    throw new AppError("not_found");
  }
}
