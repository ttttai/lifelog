import { expect, test } from "vitest";
import {
  type Budget,
  budgetAmountProblem,
  budgetAt,
  budgetUsage,
} from "./budgets";

const food = { id: "food", name: "食費", color: "green" } as const;
const dining = { id: "dining", name: "外食", color: "orange" } as const;
const medical = { id: "medical", name: "医療", color: "red" } as const;
const clothes = { id: "clothes", name: "衣服", color: "pink" } as const;

const budget = (change: Partial<Budget> = {}): Budget => ({
  month: "2027-01",
  buffer: 30_000,
  items: [
    { category: food, amount: 50_000 },
    { category: dining, amount: 20_000 },
  ],
  ...change,
});
const expense = (category: Budget["items"][0]["category"], amount: number) =>
  ({ kind: "expense", category, amount }) as const;

test("その月以前で一番新しい予算を使い、始まる前の月にはない", () => {
  const january = budget();
  const march = budget({ month: "2027-03" });
  const budgets = [january, march];

  expect(budgetAt(budgets, "2026-12")).toBeUndefined();
  expect(budgetAt(budgets, "2027-01")).toBe(january);
  expect(budgetAt(budgets, "2027-02")).toBe(january);
  expect(budgetAt(budgets, "2027-03")).toBe(march);
  expect(budgetAt(budgets, "2028-01")).toBe(march);
});

test("合計が0円の月からは、予算がない", () => {
  const budgets = [
    budget(),
    budget({ month: "2027-02", buffer: 0, items: [] }),
  ];
  expect(budgetAt(budgets, "2027-01")).toBeDefined();
  expect(budgetAt(budgets, "2027-02")).toBeUndefined();
});

test("同じカテゴリの支出を合わせ、予算のないカテゴリはバッファで受け止める", () => {
  const usage = budgetUsage(budget(), [
    expense(food, 7000),
    expense(medical, 4000),
    expense(food, 17_000),
    expense(clothes, 8000),
    { kind: "income", category: { ...food, id: "salary" }, amount: 260_000 },
  ]);

  expect(usage).toEqual({
    total: { budget: 100_000, used: 36_000 },
    items: [
      { category: food, budget: 50_000, used: 24_000 },
      { category: dining, budget: 20_000, used: 0 },
    ],
    buffer: {
      budget: 30_000,
      used: 12_000,
      expenses: [
        { category: clothes, amount: 8000 },
        { category: medical, amount: 4000 },
      ],
    },
  });
});

test("使いすぎた分は、バッファからは引かず、月の合計に入れる", () => {
  const { total, items, buffer } = budgetUsage(budget(), [
    expense(dining, 23_000),
  ]);
  expect(items[1]).toEqual({ category: dining, budget: 20_000, used: 23_000 });
  expect(buffer.used).toBe(0);
  expect(total).toEqual({ budget: 100_000, used: 23_000 });
});

test("金額は、決めた下限から99,999,999円までの整数", () => {
  expect(budgetAmountProblem(0, { min: 0 })).toBeUndefined();
  expect(budgetAmountProblem(0, { min: 1 })).toBe("too_small");
  expect(budgetAmountProblem(1.5, { min: 1 })).toBe("not_integer");
  expect(budgetAmountProblem(99_999_999, { min: 1 })).toBeUndefined();
  expect(budgetAmountProblem(100_000_000, { min: 0 })).toBe("too_large");
});
