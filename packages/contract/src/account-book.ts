import {
  AMOUNT_MAX,
  checkTransaction,
  SPLIT_METHODS,
  TRANSACTION_KINDS,
  TRANSACTION_NOTE_MAX_LENGTH,
  type TransactionField,
  type TransactionProblem,
} from "@lifelog/domain";
import { z } from "zod";
import { categorySchema } from "./categories";
import { checkDraft } from "./check-draft";
import { newRecordFields } from "./new-record";

/** APIと画面が同じ文言を使う。 */
export function transactionProblemMessage(
  path: TransactionField,
  reason: TransactionProblem,
): string {
  switch (reason) {
    case "not_integer":
      return "金額を整数で入力してください";
    case "too_small":
      return "金額は1円以上で入力してください";
    case "too_large":
      return `金額は${AMOUNT_MAX.toLocaleString("ja-JP")}円以下で入力してください`;
    case "invalid_date":
      return "日付を正しく入力してください";
    case "too_long":
      return `メモは${TRANSACTION_NOTE_MAX_LENGTH}文字以内で入力してください`;
    case "invalid_share":
      return "負担額は0円以上の整数で入力してください";
    case "duplicate_member":
      return "同じメンバーの負担額が重なっています";
    case "share_total_mismatch":
      return "負担額の合計を支出の金額と同じにしてください";
    case "kind_changed":
      return "支出と収入は、後から変えられません";
    case "not_member":
      return path === "split"
        ? "負担する人をグループのメンバーから選んでください"
        : "グループのメンバーを選んでください";
    case "category_unavailable":
      return "このカテゴリは使えません。選び直してください";
    case "split_unavailable":
      return "この分け方は使えません。選び直してください";
  }
}

// 型が違うときの理由。
const text = (path: TransactionField, reason: TransactionProblem) =>
  z.string({ error: transactionProblemMessage(path, reason) });

const shareError = {
  error: transactionProblemMessage("split", "invalid_share"),
};

export const shareSchema = z.object(
  {
    memberId: text("split", "not_member"),
    amount: z.number(shareError),
  },
  shareError,
);

export const splitSchema = z.discriminatedUnion(
  "method",
  [
    z.object({
      method: z.literal("single"),
      memberId: text("split", "not_member"),
    }),
    z.object({ method: z.literal("half") }),
    z.object({
      method: z.literal("custom"),
      shares: z.array(shareSchema, shareError),
    }),
  ],
  { error: "負担の分け方を選んでください" },
);

export const commonFields = z.object({
  amount: z.number({
    error: ({ input }) =>
      input === undefined
        ? "金額を入力してください"
        : transactionProblemMessage("amount", "not_integer"),
  }),
  date: text("date", "invalid_date"),
  categoryId: z.string({ error: "カテゴリを選んでください" }),
  note: z.string({ error: "メモを正しく入力してください" }).nullable(),
});

const expenseFields = commonFields.extend({
  kind: z.literal("expense"),
  split: splitSchema,
});
const incomeFields = commonFields.extend({
  kind: z.literal("income"),
  memberId: text("memberId", "not_member"),
});

const kindError = { error: "支出か収入かを選んでください" };
export const versionField = {
  version: z.int({ error: "読み込み直してください" }),
};

const check = checkDraft(checkTransaction, transactionProblemMessage);

export const transactionDraftSchema = z
  .discriminatedUnion("kind", [expenseFields, incomeFields], kindError)
  .transform(check);

export const createTransactionRequestSchema = z
  .discriminatedUnion(
    "kind",
    [
      expenseFields.extend(newRecordFields),
      incomeFields.extend(newRecordFields),
    ],
    kindError,
  )
  .transform(check);

export const updateTransactionRequestSchema = z
  .discriminatedUnion(
    "kind",
    [expenseFields.extend(versionField), incomeFields.extend(versionField)],
    kindError,
  )
  .transform(check);

const savedFields = {
  id: z.string(),
  version: z.int(),
  // 今の名前と色。非表示のカテゴリでも付ける。
  category: categorySchema.pick({ name: true, color: true }),
  // 保存したときのメンバー全員の負担額。収入は空。
  shares: z.array(shareSchema),
};

export const transactionSchema = z.discriminatedUnion("kind", [
  expenseFields.extend(savedFields),
  incomeFields.extend(savedFields),
]);

export type Transaction = z.infer<typeof transactionSchema>;

/** 支出、収入、固定費を同じ形にそろえたもの。 */
export const accountBookEntrySchema = z.object({
  source: z.discriminatedUnion("type", [
    z.object({ type: z.literal("transaction"), id: z.string() }),
    z.object({
      type: z.literal("fixedCost"),
      id: z.string(),
      name: z.string(),
    }),
  ]),
  kind: z.enum(TRANSACTION_KINDS),
  date: z.string(),
  amount: z.int(),
  // 受け取った人。支出はnull。
  memberId: z.string().nullable(),
  category: categorySchema.pick({ id: true, name: true, color: true }),
  // 収入はnull。
  splitMethod: z.enum(SPLIT_METHODS).nullable(),
  // 収入は空。
  shares: z.array(shareSchema),
  note: z.string().nullable(),
});

export type AccountBookEntry = z.infer<typeof accountBookEntrySchema>;

export const accountBookResponseSchema = z.object({
  // 日付の順。同じ日は、固定費、支出、収入の順。固定費は名前の順、ほかは作った順。
  entries: z.array(accountBookEntrySchema),
});

export type AccountBookResponse = z.infer<typeof accountBookResponseSchema>;
