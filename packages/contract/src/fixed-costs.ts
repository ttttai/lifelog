import {
  checkFixedCost,
  checkFixedCostChange,
  checkFixedCostEnd,
  FIXED_COST_NAME_MAX_LENGTH,
  type FixedCostField,
  type FixedCostProblem,
} from "@lifelog/domain";
import { z } from "zod";
import {
  commonFields,
  shareSchema,
  splitSchema,
  transactionProblemMessage,
  versionField,
} from "./account-book";
import { categorySchema } from "./categories";
import { checkDraft } from "./check-draft";
import { newRecordFields } from "./new-record";

/** APIと画面が同じ文言を使う。 */
export function fixedCostProblemMessage(
  path: FixedCostField,
  reason: FixedCostProblem,
): string {
  switch (reason) {
    case "empty":
      return "固定費の名前を入力してください";
    case "too_long":
      return `固定費の名前は${FIXED_COST_NAME_MAX_LENGTH}文字以内で入力してください`;
    case "invalid_day":
      return "毎月の日付は1日から31日までで指定してください";
    case "invalid_month":
      return "月を正しく指定してください";
    case "before_start":
      return path === "endMonth"
        ? "終わる月は、始まる月以降にしてください"
        : "始まる月より前からは変えられません";
    case "after_end":
      return "終わる月より後からは変えられません";
    default:
      // 金額、カテゴリ、払う人、分け方の決まりは、支出と同じ。
      // 項目によって文言が変わるのは、splitだけ。
      return transactionProblemMessage(
        path === "split" ? "split" : "memberId",
        reason,
      );
  }
}

const month = (path: FixedCostField) =>
  z.string({ error: fixedCostProblemMessage(path, "invalid_month") });

const contentFields = commonFields
  .pick({ amount: true, categoryId: true, memberId: true })
  .extend({
    name: z.string({ error: fixedCostProblemMessage("name", "empty") }),
    split: splitSchema,
    dayOfMonth: z.number({
      error: fixedCostProblemMessage("dayOfMonth", "invalid_day"),
    }),
  });

const draftFields = contentFields.extend({ startMonth: month("startMonth") });
const check = checkDraft(checkFixedCost, fixedCostProblemMessage);

export const fixedCostDraftSchema = draftFields.transform(check);

export const createFixedCostRequestSchema = draftFields
  .extend(newRecordFields)
  .transform(check);

export const changeFixedCostRequestSchema = contentFields
  .extend({ effectiveMonth: month("effectiveMonth"), ...versionField })
  .transform(checkDraft(checkFixedCostChange, fixedCostProblemMessage));

export const endFixedCostRequestSchema = z
  .object({
    // nullは終わりなし。
    endMonth: month("endMonth").nullable(),
    ...versionField,
  })
  .transform(checkDraft(checkFixedCostEnd, fixedCostProblemMessage));

export const fixedCostSchema = z.object({
  id: z.string(),
  name: z.string(),
  // 最後の月。nullは終わりなし。
  endMonth: z.string().nullable(),
  version: z.int(),
  // effectiveMonthの順。最初のものが、始まる月になる。
  revisions: z.array(
    z.object({
      effectiveMonth: z.string(),
      amount: z.int(),
      // 今の名前と色。非表示のカテゴリでも付ける。
      category: categorySchema.pick({ id: true, name: true, color: true }),
      // 払う人。
      memberId: z.string(),
      split: splitSchema,
      // 保存したときのメンバー全員の負担額。
      shares: z.array(shareSchema),
      // その日がない月は、月末になる。
      dayOfMonth: z.int(),
    }),
  ),
});

export type FixedCost = z.infer<typeof fixedCostSchema>;

export const fixedCostsResponseSchema = z.object({
  // 名前の順。終わったものも含む。
  fixedCosts: z.array(fixedCostSchema),
});

export type FixedCostsResponse = z.infer<typeof fixedCostsResponseSchema>;
