import {
  type NewRecord,
  type Share,
  splitAmount,
  type Transaction,
  type TransactionDraft,
  type TransactionField,
  type TransactionProblem,
  transactionProblemMessage,
} from "@lifelog/contract";
import {
  type ExpenseDraft,
  hasSameSplit,
  type IncomeDraft,
} from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import {
  acceptRepeatedUpdate,
  createOnce,
  hasSameFields,
} from "../../../shared/application/repeated-save";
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

export async function deleteTransaction(
  deps: { transactions: TransactionRepository },
  access: GroupAccess,
  transactionId: string,
): Promise<void> {
  if (!(await deps.transactions.delete(access, transactionId))) {
    throw new AppError("not_found");
  }
}

/** 保存する負担額。使えない分け方ならundefined。収入は空。 */
function sharesOf(
  draft: TransactionDraft,
  memberIds: string[],
): Share[] | undefined {
  if (draft.kind === "income") return [];
  const { amount, split } = draft;
  return splitAmount({ amount, memberIds, split });
}

/**
 * 送られた内容が、保存済みのものと同じか。負担額は保存したときに決まるので、
 * 今のメンバーで計算し直さず、選んだ分け方で比べる。
 */
function isSameTransaction(
  saved: Transaction,
  draft: TransactionDraft,
): boolean {
  if (draft.kind === "income") {
    return saved.kind === "income" && hasSameFields(saved, draft);
  }
  const { split, ...rest } = draft;
  return (
    saved.kind === "expense" &&
    hasSameFields<typeof rest>(saved, rest) &&
    hasSameSplit(saved.split, split)
  );
}

const fieldError = (path: TransactionField, reason: TransactionProblem) => ({
  path,
  message: transactionProblemMessage(path, reason),
});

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
