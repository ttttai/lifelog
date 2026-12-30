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
