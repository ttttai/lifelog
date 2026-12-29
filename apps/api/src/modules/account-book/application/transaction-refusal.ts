import {
  type TransactionDraft,
  type TransactionField,
  type TransactionProblem,
  transactionProblemMessage,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TransactionRepository } from "./transaction-repository";

export const fieldError = (
  path: TransactionField,
  reason: TransactionProblem,
) => ({ path, message: transactionProblemMessage(path, reason) });

/** 保存できなかったときに、どの項目が原因かを読み直して調べる。 */
export async function transactionRefusal(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  draft: TransactionDraft,
  known: {
    splitRefused: boolean;
    /** もともと付いているカテゴリは、原因にならない。 */
    currentCategoryId?: string;
  },
): Promise<AppError> {
  const invalid = await deps.transactions.findInvalidReferences(access, {
    kind: draft.kind,
    memberId: draft.memberId,
    categoryId:
      draft.categoryId === known.currentCategoryId ? null : draft.categoryId,
  });
  return new AppError("validation_failed", [
    ...(invalid.member ? [fieldError("memberId", "not_member")] : []),
    ...(invalid.category
      ? [fieldError("categoryId", "category_unavailable")]
      : []),
    // 払った人がメンバーでなければ、どの分け方も使えないので、理由にしない。
    ...(known.splitRefused && !invalid.member
      ? [fieldError("split", "split_unavailable")]
      : []),
  ]);
}
