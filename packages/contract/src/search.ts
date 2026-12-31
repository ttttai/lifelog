import { FIRST_DATE, isLocalDate, LAST_DATE } from "@lifelog/domain";
import { z } from "zod";
import { queryDate } from "./date-range";

export const SEARCH_TEXT_MAX_LENGTH = 100;

const textError = `探す言葉は${SEARCH_TEXT_MAX_LENGTH}文字以内で入力してください`;

const fields = {
  q: z
    .string({ error: textError })
    .trim()
    .max(SEARCH_TEXT_MAX_LENGTH, { error: textError })
    .default(""),
};

/** 言葉だけで探す。空なら、すべてが見つかる。 */
export const textSearchQuerySchema = z.object(fields);

/** 言葉、期間、カテゴリで探す。省いた日付は、使える最初と最後の日になる。 */
export const recordSearchQuerySchema = z
  .object({
    ...fields,
    from: queryDate("開始日").default(FIRST_DATE),
    to: queryDate("終了日").default(LAST_DATE),
    // 同じ名前のクエリが1つなら文字列、2つ以上なら配列で届く。空なら絞らない。
    category: z
      .union([z.string().transform((id) => [id]), z.array(z.string())])
      .default([]),
  })
  .refine(
    // 日付そのものの誤りは、それぞれの項目で知らせる。
    ({ from, to }) => !isLocalDate(from) || !isLocalDate(to) || from <= to,
    { path: ["to"], error: "終了日は開始日以後にしてください" },
  )
  .transform(({ category, ...query }) => ({ ...query, categoryIds: category }));

export type RecordSearchQuery = z.infer<typeof recordSearchQuerySchema>;
