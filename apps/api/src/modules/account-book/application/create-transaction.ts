import type { Transaction, TransactionDraft } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import { sharesOf } from "./shares-of";
import { transactionRefusal } from "./transaction-refusal";
import type { TransactionRepository } from "./transaction-repository";

export async function createTransaction(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  draft: TransactionDraft,
): Promise<Transaction> {
  const shares = sharesOf(draft, await deps.transactions.listMemberIds(access));
  const created =
    shares && (await deps.transactions.create(access, draft, shares));
  if (created) return created;
  throw await transactionRefusal(deps, access, draft, {
    splitRefused: !shares,
  });
}
