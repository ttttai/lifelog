import { expect, test } from "vitest";
import {
  accountsFor,
  assetAmountProblem,
  assetTotal,
  monthToRecord,
} from "./asset-records";

const mine = { id: "a", memberId: "m1" };
const partners = { id: "b", memberId: "m2" };
const shared = { id: "c", memberId: null };
const accounts = [mine, partners, shared];
const record = {
  month: "2026-12",
  balances: [
    { accountId: "a", amount: 100 },
    { accountId: "b", amount: 20 },
    { accountId: "c", amount: 3 },
  ],
};

test("二人の口座は、全体だけに入る", () => {
  expect(accountsFor(accounts)).toEqual(accounts);
  expect(accountsFor(accounts, "m1")).toEqual([mine]);
  expect(accountsFor(accounts, "m2")).toEqual([partners]);
});

test("渡した口座の分だけを足す", () => {
  expect(assetTotal(record, accounts)).toBe(123);
  expect(assetTotal(record, [mine])).toBe(100);
  // まだその月の金額がない口座。
  expect(assetTotal(record, [{ id: "new" }])).toBe(0);
});

test.each([
  [0, undefined],
  [9_999_999_999, undefined],
  [10_000_000_000, "too_large"],
  [-1, "too_small"],
  [0.5, "not_integer"],
  [Number.NaN, "not_integer"],
])("金額%s: %s", (amount, problem) => {
  expect(assetAmountProblem(amount)).toBe(problem);
});

test.each([
  // 前半は、先月の分がまだなら先月。
  ["2027-01-15", ["2026-11"], "2026-12"],
  ["2027-01-05", ["2026-12"], "2027-01"],
  ["2027-01-05", [], "2026-12"],
  // 後半は今月。
  ["2027-01-16", ["2026-11"], "2027-01"],
  ["2026-12-30", [], "2026-12"],
  ["2027-01-05", ["2026-12", "2027-01"], undefined],
  ["2027-01-31", ["2027-01"], undefined],
])("%sに、%jまで記録があれば、次は%s", (today, recorded, expected) => {
  expect(monthToRecord(today, recorded)).toBe(expected);
});
