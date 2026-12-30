import { expect, test } from "vitest";
import { amountFor, totalsOf } from "./totals";

const dinner = {
  kind: "expense" as const,
  amount: 5001,
  memberId: "a",
  shares: [
    { memberId: "a", amount: 2501 },
    { memberId: "b", amount: 2500 },
  ],
};
// 相手が参加する前に保存した支出。
const before = {
  kind: "expense" as const,
  amount: 1000,
  memberId: "a",
  shares: [{ memberId: "a", amount: 1000 }],
};
const salary = {
  kind: "income" as const,
  amount: 3000,
  memberId: "b",
  shares: [],
};

test("支出は本人の負担額、収入は受け取った人だけの金額になる", () => {
  expect([dinner, before, salary].map((entry) => amountFor(entry))).toEqual([
    5001, 1000, 3000,
  ]);
  expect(
    [dinner, before, salary].map((entry) => amountFor(entry, "a")),
  ).toEqual([2501, 1000, 0]);
  expect(
    [dinner, before, salary].map((entry) => amountFor(entry, "b")),
  ).toEqual([2500, 0, 3000]);
});

test("全体は支払った全額、メンバーは負担額の合計で、収支は収入から支出を引く", () => {
  const entries = [dinner, before, salary];

  expect(totalsOf(entries)).toEqual({
    expense: 6001,
    income: 3000,
    balance: -3001,
  });
  expect(totalsOf(entries, "a")).toEqual({
    expense: 3501,
    income: 0,
    balance: -3501,
  });
  expect(totalsOf(entries, "b")).toEqual({
    expense: 2500,
    income: 3000,
    balance: 500,
  });
  expect(totalsOf([])).toEqual({ expense: 0, income: 0, balance: 0 });
});
