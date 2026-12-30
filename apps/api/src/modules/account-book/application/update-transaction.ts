import type { Transaction, TransactionDraft } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import { acceptRepeatedUpdate } from "../../../shared/application/repeated-save";
import { getTransaction } from "./get-transaction";
import { isSameTransaction } from "./is-same-transaction";
import { sharesOf } from "./shares-of";
import { fieldError, transactionRefusal } from "./transaction-refusal";
import type { TransactionRepository } from "./transaction-repository";

export async function updateTransaction(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  transactionId: string,
  { version, ...draft }: TransactionDraft & { version: number },
): Promise<Transaction> {
  // 種類は変わらないので、書き込む前に一度だけ確かめればよい。
  const { kind } = await getTransaction(deps, access, transactionId);
  if (kind !== draft.kind) {
    throw new AppError("validation_failed", [
      fieldError("kind", "kind_changed"),
    ]);
  }

  const shares = sharesOf(draft, await deps.transactions.listMemberIds(access));
  const updated =
    shares &&
    (await deps.transactions.update(
      access,
      transactionId,
      version,
      draft,
      shares,
    ));
  if (updated) return updated;

  // 変えられなかった理由を、読み直して調べる。消えていればnot_foundになる。
  const current = await getTransaction(deps, access, transactionId);
  if (current.version !== version) {
    return acceptRepeatedUpdate(
      current,
      version,
      isSameTransaction(current, draft),
    );
  }
  throw await transactionRefusal(deps, access, draft, {
    splitRefused: !shares,
    currentCategoryId: current.categoryId,
  });
}
