import type { z } from "zod";
import {
  type FieldOf,
  type ParsedDraft,
  parseDraft,
} from "../../lib/parse-draft";
import { parseYen } from "../../lib/yen";

/** 金額とカテゴリが空でも、ほかの項目の理由と一度に出せるように確かめる。 */
export function parseFilled<Draft extends object>(
  schema: z.ZodType<Draft>,
  typed: Record<FieldOf<Draft>, unknown> & {
    /** 入力された文字。 */
    amount: string;
    categoryId: string | undefined;
  },
): ParsedDraft<Draft> {
  const amount = parseYen(typed.amount);
  // 読めない金額は、空のときと違う理由になるように、数でない値にする。
  const isEmpty = typed.amount.trim() === "";
  const input = { ...typed, amount: amount ?? (isEmpty ? undefined : NaN) };
  const parsed = parseDraft(schema, input);
  if (!parsed.errors) return parsed;
  // 空の項目があると、ほかの項目の決まりまで確かめられない。仮の値で確かめ直す。
  const rest = parseDraft(schema, {
    ...input,
    amount: amount ?? 0,
    categoryId: input.categoryId ?? "",
  });
  return { errors: { ...rest.errors, ...parsed.errors } };
}
