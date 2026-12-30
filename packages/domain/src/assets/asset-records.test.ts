import { expect, test } from "vitest";
import {
  accountsFor,
  assetAmountProblem,
  assetTotal,
  balanceToRecord,
  latestAssetTotal,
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

test("口座の金額は、その月と1つ前の記録から読み、後からできた口座は省ける", () => {
  const of = (month: string, amounts: Record<string, number>) => ({
    month,
    balances: Object.entries(amounts).map(([accountId, amount]) => ({
      accountId,
      amount,
    })),
  });
  const records = [
    of("2026-10", { a: 1 }),
    of("2026-11", { a: 2, b: 7 }),
    of("2026-12", { a: 3 }),
  ];
  expect(balanceToRecord(records, "a", "2026-12")).toEqual({
    current: 3,
    previous: 2,
    isMissing: false,
    canOmit: false,
  });
  expect(balanceToRecord(records, "b", "2026-12")).toEqual({
    previous: 7,
    isMissing: true,
    canOmit: false,
  });
  expect(balanceToRecord(records, "b", "2026-10")).toEqual({
    isMissing: true,
    canOmit: true,
  });
  // まだ1度も記録していない口座は、省けない。
  expect(balanceToRecord(records, "new", "2027-01")).toEqual({
    isMissing: false,
    canOmit: false,
  });
});

test("その月の記録がなければ、それより前で一番新しい記録の合計を使う", () => {
  const records = [
    { month: "2026-09", balances: [{ accountId: "a", amount: 100 }] },
    {
      month: "2026-11",
      balances: [
        { accountId: "a", amount: 150 },
        { accountId: "b", amount: 7 },
      ],
    },
    { month: "2026-12", balances: [{ accountId: "b", amount: 8 }] },
  ];
  const all = [{ id: "a" }, { id: "b" }];
  const at = (month: string, accounts = all) =>
    latestAssetTotal(records, accounts, month);
  expect(at("2026-11")).toEqual({ month: "2026-11", total: 157 });
  expect(at("2026-10")).toEqual({ month: "2026-09", total: 100 });
  expect(at("2027-03")).toEqual({ month: "2026-12", total: 8 });
  // ほかの口座の金額しかない記録は使わない。
  expect(at("2027-03", [{ id: "a" }])).toEqual({
    month: "2026-11",
    total: 150,
  });
  // 後の月の記録は使わない。
  expect(at("2026-08")).toBeUndefined();
  expect(at("2026-10", [{ id: "b" }])).toBeUndefined();
});
