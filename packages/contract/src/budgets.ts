import {
  AMOUNT_MAX,
  type AmountProblem,
  budgetAmountProblem,
} from "@lifelog/domain";
import { z } from "zod";
import { categorySchema } from "./categories";

function amountMessage(reason: AmountProblem, min: 0 | 1): string {
  switch (reason) {
    case "not_integer":
      return "金額は数字で入力してください";
    case "too_small":
      return `金額は${min}円以上で入力してください`;
    case "too_large":
      return `金額は${AMOUNT_MAX.toLocaleString("en-US")}円以下で入力してください`;
  }
}

/** APIと画面が同じ文言を使う。 */
const amountSchema = (min: 0 | 1) =>
  z
    .number({
      error: ({ input }) =>
        input === undefined
          ? "金額を入力してください"
          : amountMessage("not_integer", min),
    })
    .superRefine((amount, context) => {
      const reason = budgetAmountProblem(amount, { min });
      if (!reason) return;
      context.addIssue({ code: "custom", message: amountMessage(reason, min) });
    });

export const budgetAmountSchema = amountSchema(1);
export const budgetBufferSchema = amountSchema(0);

const itemsError = "カテゴリごとの予算を正しく指定してください";

export const budgetDraftSchema = z.object({
  buffer: budgetBufferSchema,
  items: z
    .array(
      z.object({
        categoryId: z.string({ error: itemsError }),
        amount: budgetAmountSchema,
      }),
      { error: itemsError },
    )
    .refine(
      (items) =>
        new Set(items.map(({ categoryId }) => categoryId)).size ===
        items.length,
      { error: itemsError },
    ),
});

export const budgetSchema = z.object({
  // この月から、次の予算の前の月まで効く。
  month: z.string(),
  buffer: z.int(),
  // カテゴリの並び順。
  items: z.array(
    z.object({
      category: categorySchema.pick({ id: true, name: true, color: true }),
      amount: z.int(),
    }),
  ),
});

export const budgetsResponseSchema = z.object({
  // 月の順。
  budgets: z.array(budgetSchema),
});

export type BudgetsResponse = z.infer<typeof budgetsResponseSchema>;
