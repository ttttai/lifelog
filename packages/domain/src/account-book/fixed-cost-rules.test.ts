import { expect, test } from "vitest";
import {
  changeableMonths,
  checkFixedCost,
  checkFixedCostChange,
  checkFixedCostEnd,
  effectiveMonthProblem,
  endableMonths,
  endMonthProblem,
  type FixedCostContent,
} from "./fixed-cost-rules";

const content: FixedCostContent = {
  name: "家賃",
  amount: 98_000,
  categoryId: "c1",
  memberId: "a",
  split: { method: "half" },
  dayOfMonth: 27,
};

test.each<[string, Partial<FixedCostContent>, string, string]>([
  ["空の名前", { name: " 　" }, "name", "empty"],
  ["101文字の名前", { name: "あ".repeat(101) }, "name", "too_long"],
  ["0円", { amount: 0 }, "amount", "too_small"],
  ["1億円", { amount: 100_000_000 }, "amount", "too_large"],
  ["小数の金額", { amount: 0.5 }, "amount", "not_integer"],
  ["0日", { dayOfMonth: 0 }, "dayOfMonth", "invalid_day"],
  ["32日", { dayOfMonth: 32 }, "dayOfMonth", "invalid_day"],
  ["小数の日", { dayOfMonth: 1.5 }, "dayOfMonth", "invalid_day"],
  [
    "合計の違うカスタム",
    { split: { method: "custom", shares: [{ memberId: "a", amount: 1 }] } },
    "split",
    "share_total_mismatch",
  ],
])("%sは、作るときも変えるときも断る", (_, change, path, reason) => {
  const refused = { ok: false, errors: [{ path, reason }] };
  expect(
    checkFixedCost({ ...content, ...change, startMonth: "2027-01" }),
  ).toEqual(refused);
  expect(
    checkFixedCostChange({ ...content, ...change, effectiveMonth: "2027-01" }),
  ).toEqual(refused);
});

test.each(["1999-12", "2100-01", "2027-13", "2027-1", "2027-01-01", ""])(
  "使えない月を断る: %s",
  (month) => {
    const refused = (path: string) => ({
      ok: false,
      errors: [{ path, reason: "invalid_month" }],
    });
    expect(checkFixedCost({ ...content, startMonth: month })).toEqual(
      refused("startMonth"),
    );
    expect(checkFixedCostChange({ ...content, effectiveMonth: month })).toEqual(
      refused("effectiveMonth"),
    );
    expect(checkFixedCostEnd({ endMonth: month })).toEqual(refused("endMonth"));
  },
);

test("範囲の両端を受け付け、名前の前後の空白を除く", () => {
  for (const [startMonth, dayOfMonth, amount] of [
    ["2000-01", 1, 1],
    ["2099-12", 31, 99_999_999],
  ] as const) {
    const draft = { ...content, startMonth, dayOfMonth, amount };
    const name = "あ".repeat(100);
    expect(checkFixedCost({ ...draft, name: ` ${name}　` })).toEqual({
      ok: true,
      value: { ...draft, name },
    });
  }
  for (const endMonth of ["2000-01", "2099-12", null]) {
    expect(checkFixedCostEnd({ endMonth })).toEqual({
      ok: true,
      value: { endMonth },
    });
  }
});

test("変える月は、始まる月から終わる月までにする", () => {
  const revisions = [
    { effectiveMonth: "2027-02" },
    { effectiveMonth: "2027-04" },
  ];
  expect(changeableMonths({ endMonth: null, revisions })).toEqual({
    min: "2027-02",
    max: "2099-12",
  });
  expect(changeableMonths({ endMonth: "2027-05", revisions })).toEqual({
    min: "2027-02",
    max: "2027-05",
  });
  const problem = (month: string, endMonth: string | null) =>
    effectiveMonthProblem({ endMonth, revisions }, month);

  expect(problem("2027-01", null)).toBe("before_start");
  expect(problem("2027-02", null)).toBeUndefined();
  expect(problem("2099-12", null)).toBeUndefined();
  expect(problem("2027-05", "2027-05")).toBeUndefined();
  expect(problem("2027-06", "2027-05")).toBe("after_end");
});

test("終わる月は、始まる月以降にする", () => {
  const revisions = [
    { effectiveMonth: "2027-02" },
    { effectiveMonth: "2027-04" },
  ];
  expect(endableMonths({ revisions })).toEqual({
    min: "2027-02",
    max: "2099-12",
  });
  expect(endMonthProblem({ revisions }, "2027-01")).toBe("before_start");
  expect(endMonthProblem({ revisions }, "2027-02")).toBeUndefined();
  expect(endMonthProblem({ revisions }, null)).toBeUndefined();
});
