import {
  CATEGORY_COLORS,
  CATEGORY_KINDS,
  CATEGORY_MAX_COUNT,
  CATEGORY_NAME_MAX_LENGTH,
  type CategoryDraft,
  type CategoryProblem,
  checkCategory,
  TRANSACTION_KINDS,
} from "@lifelog/domain";
import { z } from "zod";
import { checkDraft } from "./check-draft";

/** APIと画面が同じ文言を使う。 */
export function categoryProblemMessage(
  _path: keyof CategoryDraft,
  reason: CategoryProblem,
): string {
  switch (reason) {
    case "empty":
      return "カテゴリ名を入力してください";
    case "too_long":
      return `カテゴリ名は${CATEGORY_NAME_MAX_LENGTH}文字以内で入力してください`;
    case "invalid_color":
      return "色を選んでください";
    case "too_many":
      return `カテゴリは、非表示のものも含めて${CATEGORY_MAX_COUNT}件までです`;
  }
}

const kindError = { error: "カテゴリの種類を正しく指定してください" };
const kind = z.enum(CATEGORY_KINDS, kindError);

const draftFields = z.object({
  name: z.string({ error: categoryProblemMessage("name", "empty") }),
  color: z.enum(CATEGORY_COLORS, {
    error: categoryProblemMessage("color", "invalid_color"),
  }),
});

const check = checkDraft(checkCategory, categoryProblemMessage);

export const categoriesQuerySchema = z.object({ kind });

// 家計簿の記録から数えるので、予定のカテゴリでは使えない。
export const frequentCategoriesQuerySchema = z.object({
  kind: z.enum(TRANSACTION_KINDS, kindError),
});

export const createCategoryRequestSchema = draftFields
  .extend({ kind })
  .transform(check);

export const updateCategoryRequestSchema = draftFields.transform(check);

export const categoryVisibilitySchema = z.object({
  hidden: z.boolean({ error: "非表示かどうかを指定してください" }),
});

/** 記録を移さずに、カテゴリだけを外す。予定のカテゴリでだけ使える。 */
export const MOVE_TO_NONE = "none";

export const deleteCategoryQuerySchema = z.object({
  // 使っている記録を移す先のカテゴリ。使っている記録がなければ省く。
  moveTo: z.string().optional(),
});

export const categoryUsageSchema = z.object({
  /** 予定のカテゴリでは予定、支出と収入のカテゴリでは家計簿の記録の件数。 */
  records: z.number(),
  /** 過去の月の内容だけで使っている固定費も数える。 */
  fixedCosts: z.number(),
});

export type CategoryUsage = z.infer<typeof categoryUsageSchema>;

const orderError = "並び順を正しく指定してください";

export const categoryOrderSchema = z.object({
  kind,
  // 非表示のものも含む、その種類のすべて。
  categoryIds: z.array(z.string({ error: orderError }), { error: orderError }),
});

export const categorySchema = draftFields.extend({
  id: z.string(),
  kind,
  hidden: z.boolean(),
});

export type Category = z.infer<typeof categorySchema>;

export const categoriesResponseSchema = z.object({
  // 並び順。非表示のものも含む。
  categories: z.array(categorySchema),
});

export type CategoriesResponse = z.infer<typeof categoriesResponseSchema>;
