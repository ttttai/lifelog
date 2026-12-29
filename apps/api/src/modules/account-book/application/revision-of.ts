import {
  type FixedCostContent,
  type RevisionContent,
  splitAmount,
  type YearMonth,
} from "@lifelog/domain";

/** 保存する内容。負担額は、今のメンバーで決める。使えない分け方ならundefined。 */
export function revisionOf(
  { amount, categoryId, memberId, split, dayOfMonth }: FixedCostContent,
  effectiveMonth: YearMonth,
  memberIds: string[],
): RevisionContent | undefined {
  const shares = splitAmount({ amount, payerId: memberId, memberIds, split });
  return (
    shares && {
      effectiveMonth,
      amount,
      categoryId,
      memberId,
      splitMethod: split.method,
      shares,
      dayOfMonth,
    }
  );
}
