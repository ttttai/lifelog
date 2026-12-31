import type { YearMonth } from "../calendar/month-grid";
import type { CategoryColor } from "../categories/category-rules";

import {
  AMOUNT_MAX,
  type AmountProblem,
  type TransactionKind,
} from "./transaction-rules";

type BudgetCategory = { id: string; name: string; color: CategoryColor };

/** monthから、次に変えた月の前の月までの、1か月の予算。 */
export type Budget = {
  month: YearMonth;
  /** 予算を付けていないカテゴリの支出を受け止める分。 */
  buffer: number;
  /** カテゴリの並び順。 */
  items: { category: BudgetCategory; amount: number }[];
};

/** 保存する内容。 */
export type BudgetDraft = {
  buffer: number;
  items: { categoryId: string; amount: number }[];
};

/** 使った額が予算を超えることもある。 */
export type BudgetGauge = { budget: number; used: number };

export type BudgetUsage = {
  /** バッファも含む、月の合計。 */
  total: BudgetGauge;
  items: (BudgetGauge & { category: BudgetCategory })[];
  buffer: BudgetGauge & {
    /** 予算を付けていないカテゴリの支出。金額の多い順。 */
    expenses: { category: BudgetCategory; amount: number }[];
  };
};

type Entry = {
  kind: TransactionKind;
  amount: number;
  category: BudgetCategory;
};

export function budgetAmountProblem(
  amount: number,
  { min }: { min: 0 | 1 },
): AmountProblem | undefined {
  if (!Number.isInteger(amount)) return "not_integer";
  if (amount < min) return "too_small";
  return amount > AMOUNT_MAX ? "too_large" : undefined;
}

export const budgetTotal = ({
  buffer,
  items,
}: {
  buffer: number;
  items: { amount: number }[];
}): number => items.reduce((sum, { amount }) => sum + amount, buffer);

/** その月の予算。budgetsは月の順。合計が0円なら、予算をやめたものとしてundefinedにする。 */
export function budgetAt(
  budgets: Budget[],
  month: YearMonth,
): Budget | undefined {
  const budget = budgets.findLast((each) => each.month <= month);
  return budget && budgetTotal(budget) > 0 ? budget : undefined;
}

/** 1か月の支出を、予算と比べる。使いすぎた分は、バッファからは引かない。 */
export function budgetUsage(budget: Budget, entries: Entry[]): BudgetUsage {
  const spent = new Map<string, { category: BudgetCategory; amount: number }>();
  for (const { kind, category, amount } of entries) {
    if (kind !== "expense") continue;
    const before = spent.get(category.id)?.amount ?? 0;
    spent.set(category.id, { category, amount: before + amount });
  }
  const budgeted = new Set(budget.items.map(({ category }) => category.id));
  const expenses = [...spent.values()]
    .filter(({ category }) => !budgeted.has(category.id))
    .sort((a, b) => b.amount - a.amount);
  const sum = (amounts: { amount: number }[]) =>
    amounts.reduce((total, { amount }) => total + amount, 0);
  return {
    total: { budget: budgetTotal(budget), used: sum([...spent.values()]) },
    items: budget.items.map(({ category, amount }) => ({
      category,
      budget: amount,
      used: spent.get(category.id)?.amount ?? 0,
    })),
    buffer: { budget: budget.buffer, used: sum(expenses), expenses },
  };
}
