import {
  type Share,
  splitAmount,
  type TransactionDraft,
} from "@lifelog/contract";

/** 保存する負担額。使えない分け方ならundefined。収入は空。 */
export function sharesOf(
  draft: TransactionDraft,
  memberIds: string[],
): Share[] | undefined {
  if (draft.kind === "income") return [];
  const { amount, memberId: payerId, split } = draft;
  return splitAmount({ amount, payerId, memberIds, split });
}
