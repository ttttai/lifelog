import type {
  NewRecord,
  Transaction,
  TransactionDraft,
} from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import { createOnce } from "../../../shared/application/repeated-save";
import { isSameTransaction } from "./is-same-transaction";
import { sharesOf } from "./shares-of";
import { transactionRefusal } from "./transaction-refusal";
import type { TransactionRepository } from "./transaction-repository";
import { updateTransaction } from "./update-transaction";

export async function createTransaction(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  { id, ...draft }: NewRecord<TransactionDraft>,
): Promise<{ saved: Transaction; isNew: boolean }> {
  const shares = sharesOf(draft, await deps.transactions.listMemberIds(access));
  return createOnce<Transaction>({
    create: async () =>
      shares && (await deps.transactions.create(access, id, draft, shares)),
    find: () => deps.transactions.find(access, id),
    isSame: (saved) => isSameTransaction(saved, draft),
    replace: ({ version }) =>
      updateTransaction(deps, access, id, { ...draft, version }),
    isIdTaken: () => deps.transactions.isIdTaken(access, id),
    refusal: () =>
      transactionRefusal(deps, access, draft, { splitRefused: !shares }),
  });
}
