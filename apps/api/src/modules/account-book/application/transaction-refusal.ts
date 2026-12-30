import {
  type TransactionField,
  type TransactionProblem,
  transactionProblemMessage,
} from "@lifelog/contract";
import type { ExpenseDraft, IncomeDraft } from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { TransactionRepository } from "./transaction-repository";

export const fieldError = (
  path: TransactionField,
  reason: TransactionProblem,
) => ({ path, message: transactionProblemMessage(path, reason) });

/**
 * 保存できなかったときに、どの項目が原因かを読み直して調べる。
 * カテゴリと分け方の決まりは同じなので、固定費でも使う。
 */
export async function transactionRefusal(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  draft:
    | Pick<ExpenseDraft, "kind" | "categoryId">
    | Pick<IncomeDraft, "kind" | "categoryId" | "memberId">,
  known: {
    splitRefused: boolean;
    /** もともと付いているカテゴリは、原因にならない。 */
    currentCategoryId?: string;
  },
): Promise<AppError> {
  const invalid = await deps.transactions.findInvalidReferences(access, {
    kind: draft.kind,
    memberId: draft.kind === "income" ? draft.memberId : null,
    categoryId:
      draft.categoryId === known.currentCategoryId ? null : draft.categoryId,
  });
  return new AppError("validation_failed", [
    ...(invalid.member ? [fieldError("memberId", "not_member")] : []),
    ...(invalid.category
      ? [fieldError("categoryId", "category_unavailable")]
      : []),
    ...(known.splitRefused ? [fieldError("split", "split_unavailable")] : []),
  ]);
}
