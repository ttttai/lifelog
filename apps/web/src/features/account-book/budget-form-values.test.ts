import type { Budget } from "@lifelog/contract";
import { expect, test } from "vitest";
import {
  budgetInput,
  changeNote,
  parseBudget,
  typedTotal,
} from "./budget-form-values";

const budgets: Budget[] = [
  {
    month: "2027-01",
    buffer: 30_000,
    items: [
      {
        category: { id: "food", name: "食費", color: "green" },
        amount: 50_000,
      },
    ],
  },
];
const input = (amount: string, buffer = "") => ({
  rows: [{ categoryId: "food", amount }],
  buffer,
});

test("その月の予算を入れておき、まだない月は空にする", () => {
  expect(budgetInput(budgets, "2027-02")).toEqual(input("50,000", "30,000"));
  expect(budgetInput(budgets, "2026-12")).toEqual({ rows: [], buffer: "" });
});

test("合計は、読めない金額を0円とする", () => {
  expect(typedTotal(input("50,000", "3,000"))).toBe(53_000);
  expect(typedTotal(input("abc"))).toBe(0);
});

test("空のバッファは0円にする", () => {
  expect(parseBudget(input("50,000"))).toEqual({
    draft: { buffer: 0, items: [{ categoryId: "food", amount: 50_000 }] },
  });
});

test.each([
  ["", "金額を入力してください"],
  ["abc", "金額は数字で入力してください"],
  ["0", "金額は1円以上で入力してください"],
  ["100,000,000", "金額は99,999,999円以下で入力してください"],
])("カテゴリの金額が「%s」なら、理由を返す", (amount, message) => {
  expect(parseBudget(input(amount))).toEqual({
    errors: { rows: { food: message } },
  });
});

test("バッファの金額が正しくなければ、理由を返す", () => {
  expect(parseBudget(input("1", "x"))).toEqual({
    errors: { rows: {}, buffer: "金額は数字で入力してください" },
  });
});

test("いつから変わるかを、前と後の月の予算に合わせて書く", () => {
  const same = "毎月、同じ予算を使います。";
  expect(changeNote([], "2027-01")).toBe(`${same}この予算は1月から使います。`);
  expect(changeNote(budgets, "2028-01")).toBe(
    `${same}変えると1月から変わり、12月までの予算はそのまま残ります。`,
  );
  expect(changeNote(budgets, "2026-12")).toBe(
    `${same}この予算は12月から使います。2027年1月から変えてある予算も、この内容になります。`,
  );
});
