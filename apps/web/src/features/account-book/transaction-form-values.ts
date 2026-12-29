import {
  type Group,
  type LocalDate,
  type Transaction,
  type TransactionDraft,
  type TransactionKind,
  transactionDraftSchema,
} from "@lifelog/contract";
import type { TransactionInput } from "../../lib/add-draft";
import type { ParsedDraft } from "../../lib/parse-draft";
import { parseYen } from "../../lib/yen";
import { parseFilled } from "./parse-filled";
import { splitDraft, splitValues, toText } from "./split-values";

export const newValues = (
  day: LocalDate,
  myMemberId: string,
): TransactionInput => ({
  amount: "",
  date: day,
  memberId: myMemberId,
  note: "",
  categories: {},
  splitMethod: "single",
  bearerId: myMemberId,
});

export function editValues(
  transaction: Transaction,
  group: Group,
): TransactionInput {
  const { kind, categoryId, category } = transaction;
  return {
    ...newValues(transaction.date, group.myMemberId),
    amount: toText(transaction.amount),
    note: transaction.note ?? "",
    categories: { [kind]: { id: categoryId, ...category } },
    ...(transaction.kind === "expense"
      ? splitValues(transaction.split, group)
      : { memberId: transaction.memberId }),
  };
}

/** APIと同じ規則で確かめる。 */
export function checkValues(
  kind: TransactionKind,
  values: TransactionInput,
  memberIds: string[],
): ParsedDraft<TransactionDraft> {
  return parseFilled(transactionDraftSchema, {
    kind,
    amount: parseYen(values.amount),
    date: values.date,
    categoryId: values.categories[kind]?.id,
    memberId: values.memberId,
    note: values.note,
    // 収入では読まれない。
    split: splitDraft(values, memberIds),
  });
}
