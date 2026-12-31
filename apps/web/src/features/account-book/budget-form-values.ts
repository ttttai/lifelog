import {
  addMonths,
  type Budget,
  type BudgetDraft,
  budgetAmountSchema,
  budgetAt,
  budgetBufferSchema,
  type YearMonth,
} from "@lifelog/contract";
import { shortMonthLabel } from "../../lib/date-label";
import { parseYen } from "../../lib/yen";

/** 予算の入力。金額は、入力欄の文字のまま。 */
export type BudgetInput = {
  rows: { categoryId: string; amount: string }[];
  buffer: string;
};

const toText = (amount: number) => amount.toLocaleString("en-US");

/** その月の予算を入れておく。まだなければ空。 */
export function budgetInput(budgets: Budget[], month: YearMonth): BudgetInput {
  const budget = budgetAt(budgets, month);
  return {
    rows:
      budget?.items.map(({ category, amount }) => ({
        categoryId: category.id,
        amount: toText(amount),
      })) ?? [],
    buffer: budget ? toText(budget.buffer) : "",
  };
}

/** 入力した金額の合計。読めない金額は0円とする。 */
export const typedTotal = ({ rows, buffer }: BudgetInput) =>
  [...rows.map(({ amount }) => amount), buffer].reduce(
    (sum, text) => sum + (parseYen(text) ?? 0),
    0,
  );

/** カテゴリごとの理由。bufferはバッファの理由。 */
export type BudgetErrors = {
  rows: Record<string, string>;
  buffer?: string;
};

/** 入力された金額をAPIと同じ規則で確かめる。 */
export function parseBudget({
  rows,
  buffer,
}: BudgetInput):
  | { draft: BudgetDraft; errors?: undefined }
  | { errors: BudgetErrors } {
  // 読めない金額は、空のときと違う理由になるように、数でない値にする。
  const read = (text: string) =>
    text.trim() === "" ? undefined : (parseYen(text) ?? Number.NaN);
  const errors: BudgetErrors = { rows: {} };
  const items: BudgetDraft["items"] = [];
  for (const { categoryId, amount } of rows) {
    const parsed = budgetAmountSchema.safeParse(read(amount));
    if (parsed.success) items.push({ categoryId, amount: parsed.data });
    else errors.rows[categoryId] = parsed.error.issues[0]?.message ?? "";
  }
  const parsedBuffer = budgetBufferSchema.safeParse(read(buffer) ?? 0);
  if (!parsedBuffer.success) {
    errors.buffer = parsedBuffer.error.issues[0]?.message;
  }
  return parsedBuffer.success && items.length === rows.length
    ? { draft: { buffer: parsedBuffer.data, items } }
    : { errors };
}

/** その月から予算を変えると、何が起きるか。 */
export function changeNote(budgets: Budget[], month: YearMonth): string {
  const label = (each: YearMonth) => shortMonthLabel(each, month);
  // 直前の月は、年が違っても月だけでわかる。
  const previous = Number(addMonths(month, -1).slice(5));
  const start = budgets.some((budget) => budget.month < month)
    ? `変えると${label(month)}から変わり、${previous}月までの予算はそのまま残ります。`
    : `この予算は${label(month)}から使います。`;
  const next = budgets.find((budget) => budget.month > month);
  return [
    "毎月、同じ予算を使います。",
    start,
    next && `${label(next.month)}から変えてある予算も、この内容になります。`,
  ].join("");
}
