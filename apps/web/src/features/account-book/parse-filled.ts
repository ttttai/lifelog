import type { z } from "zod";
import {
  type FieldOf,
  type ParsedDraft,
  parseDraft,
} from "../../lib/parse-draft";

/** 金額とカテゴリが空でも、ほかの項目の理由と一度に出せるように確かめる。 */
export function parseFilled<Draft extends object>(
  schema: z.ZodType<Draft>,
  input: Record<FieldOf<Draft>, unknown> & {
    amount: number | undefined;
    categoryId: string | undefined;
  },
): ParsedDraft<Draft> {
  const parsed = parseDraft(schema, input);
  if (!parsed.errors) return parsed;
  // 空の項目があると、ほかの項目の決まりまで確かめられない。仮の値で確かめ直す。
  const rest = parseDraft(schema, {
    ...input,
    amount: input.amount ?? 0,
    categoryId: input.categoryId ?? "",
  });
  return { errors: { ...rest.errors, ...parsed.errors } };
}
