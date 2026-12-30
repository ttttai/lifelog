import { expect, test } from "vitest";
import type { Split } from "./split";
import {
  checkTransaction,
  type ExpenseDraft,
  type TransactionDraft,
} from "./transaction-rules";

const expense: ExpenseDraft = {
  kind: "expense",
  amount: 5000,
  date: "2027-01-22",
  categoryId: "c1",
  split: { method: "half" },
  note: null,
};
const { split: _, ...common } = expense;
const income: TransactionDraft = {
  ...common,
  kind: "income",
  memberId: "a",
};

test.each([
  ["0円", { amount: 0 }, "amount", "too_small"],
  ["負の金額", { amount: -1 }, "amount", "too_small"],
  ["1億円", { amount: 100_000_000 }, "amount", "too_large"],
  ["小数", { amount: 100.5 }, "amount", "not_integer"],
  ["数でない金額", { amount: Number.NaN }, "amount", "not_integer"],
  ["存在しない日付", { date: "2027-02-29" }, "date", "invalid_date"],
  ["範囲より前の日付", { date: "1999-12-31" }, "date", "invalid_date"],
  ["範囲より後の日付", { date: "2100-01-01" }, "date", "invalid_date"],
  ["2001文字のメモ", { note: "あ".repeat(2001) }, "note", "too_long"],
])("%sは、支出でも収入でも断る", (_, change, path, reason) => {
  for (const draft of [expense, income]) {
    expect(checkTransaction({ ...draft, ...change })).toEqual({
      ok: false,
      errors: [{ path, reason }],
    });
  }
});

test("1円と99,999,999円は受け付け、メモを整える", () => {
  for (const amount of [1, 99_999_999]) {
    expect(checkTransaction({ ...expense, amount, note: " 夕食 " })).toEqual({
      ok: true,
      value: { ...expense, amount, note: "夕食" },
    });
    expect(checkTransaction({ ...income, amount, note: "　" })).toEqual({
      ok: true,
      value: { ...income, amount, note: null },
    });
  }
});

const custom = (...shares: [string, number][]): Split => ({
  method: "custom",
  shares: shares.map(([memberId, amount]) => ({ memberId, amount })),
});

test.each<[string, Split, string]>([
  ["合計が違う", custom(["a", 2500], ["b", 2499]), "share_total_mismatch"],
  ["負の負担額", custom(["a", 5001], ["b", -1]), "invalid_share"],
  ["小数の負担額", custom(["a", 2500.5], ["b", 2499.5]), "invalid_share"],
  ["同じ人が2回", custom(["a", 2500], ["a", 2500]), "duplicate_member"],
])("カスタムで、%sなら断る", (_, split, reason) => {
  expect(checkTransaction({ ...expense, split })).toEqual({
    ok: false,
    errors: [{ path: "split", reason }],
  });
});

test("0円を含むカスタムを受け付ける", () => {
  const split = custom(["a", 5000], ["b", 0]);
  expect(checkTransaction({ ...expense, split })).toEqual({
    ok: true,
    value: { ...expense, split },
  });
});

test("金額が正しくなければ、合計の違いは理由にしない", () => {
  expect(
    checkTransaction({
      ...expense,
      amount: 0,
      date: "x",
      split: custom(["a", 100], ["b", 0]),
    }),
  ).toEqual({
    ok: false,
    errors: [
      { path: "amount", reason: "too_small" },
      { path: "date", reason: "invalid_date" },
    ],
  });
});
