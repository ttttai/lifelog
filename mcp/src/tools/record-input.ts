import { z } from "zod";

const MAX_COUNT = 100;

export const sourceIdField = z
  .string()
  .min(1)
  .optional()
  .describe(
    "ほかのアプリから移すときの、元の記録の番号（例: notion:<ページの番号>）。付けると、同じ記録を二重に追加しない",
  );

export const confirmedField = z
  .boolean()
  .default(false)
  .describe("内容を利用者に見せて了承をもらったときだけ、trueにする");

export const recordIdField = z.string().describe("一覧で調べた記録の番号");

/** 1回に扱える件数を決める。 */
export const manyOf = <Item extends z.ZodType>(item: Item) =>
  z.array(item).min(1).max(MAX_COUNT);

export const deleteInput = z.strictObject({
  ids: manyOf(recordIdField),
  confirmed: confirmedField,
});

export const adding = { readOnlyHint: false, destructiveHint: false };
export const updating = { readOnlyHint: false, destructiveHint: false };
export const deleting = { readOnlyHint: false, destructiveHint: true };

const memberId = z.string().describe("get_overviewのメンバーの番号");

export const splitField = z
  .discriminatedUnion("method", [
    z.strictObject({ method: z.literal("single"), memberId }),
    z.strictObject({ method: z.literal("half") }),
    z.strictObject({
      method: z.literal("custom"),
      shares: z.array(z.strictObject({ memberId, amount: z.number() })),
    }),
  ])
  .describe(
    "支出の負担の分け方。singleは1人が全額、halfは割り勘、customはメンバーごとの金額（合計を支出の金額と同じにする）",
  );
