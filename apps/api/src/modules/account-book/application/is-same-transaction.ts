import type { Transaction, TransactionDraft } from "@lifelog/contract";
import { hasSameSplit } from "@lifelog/domain";
import { hasSameFields } from "../../../shared/application/repeated-save";

/**
 * 送られた内容が、保存済みのものと同じか。負担額は保存したときに決まるので、
 * 今のメンバーで計算し直さず、選んだ分け方で比べる。
 */
export function isSameTransaction(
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
