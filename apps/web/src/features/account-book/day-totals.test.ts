import { monthGrid, totalsOf, toYearMonth } from "@lifelog/contract";
import { expect, test } from "vitest";
import { sampleEntry } from "../../test-api";
import { dayTotals, monthTotals } from "./day-totals";

const halved = (date: string, amount: number, note: string) =>
  sampleEntry({
    date,
    amount,
    note,
    splitMethod: "half",
    shares: [
      { memberId: "m1", amount: Math.ceil(amount / 2) },
      { memberId: "m2", amount: Math.floor(amount / 2) },
    ],
  });
const salary = sampleEntry({
  kind: "income",
  date: "2027-01-25",
  amount: 260_000,
  memberId: "m2",
  splitMethod: null,
  shares: [],
  note: "給与",
});
const entries = [
  halved("2026-12-31", 4301, "そば"),
  sampleEntry({ date: "2027-01-22", amount: 600, note: "コーヒー" }),
  halved("2027-01-22", 5001, "昼食"),
  halved("2027-01-25", 2380, "洗剤"),
  salary,
  halved("2027-02-02", 1800, "電池"),
];

test("日ごとに、支出と収入を別々に合計する", () => {
  expect([...dayTotals(entries)]).toEqual([
    ["2026-12-31", { expense: 4301, income: 0 }],
    ["2027-01-22", { expense: 5601, income: 0 }],
    ["2027-01-25", { expense: 2380, income: 260_000 }],
    ["2027-02-02", { expense: 1800, income: 0 }],
  ]);
});

test("メンバーを選ぶと負担額と本人の収入になり、0円の日は含めない", () => {
  const days = dayTotals(
    [...entries, sampleEntry({ date: "2027-01-05", note: "自分の本" })],
    "m2",
  );

  expect(days.get("2027-01-22")).toEqual({ expense: 2500, income: 0 });
  expect(days.get("2027-01-25")).toEqual({ expense: 1190, income: 260_000 });
  expect(days.has("2027-01-05")).toBe(false);
});

test("月の合計は、前後の月の日付を含めない", () => {
  expect(monthTotals(entries, "2027-01")).toEqual({
    expense: 7981,
    income: 260_000,
    balance: 252_019,
  });
});

test.each([undefined, "m1", "m2"])(
  "日ごとの合計を足すと、月の合計になる: %s",
  (member) => {
    const many = monthGrid("2027-01").flatMap((date, index) => [
      halved(date, 101 * (index + 1), `${date}の支出`),
      { ...salary, date, amount: index + 1 },
      halved(date, 7, `${date}のもう1件`),
    ]);
    const month = monthTotals(many, "2027-01", member);
    const days = [...dayTotals(many, member)].filter(
      ([date]) => toYearMonth(date) === "2027-01",
    );

    expect(days.reduce((sum, [, { expense }]) => sum + expense, 0)).toBe(
      month.expense,
    );
    expect(days.reduce((sum, [, { income }]) => sum + income, 0)).toBe(
      month.income,
    );
    // すべての日を足すと、期間の全体の合計と同じになる。
    expect(totalsOf(many, member).expense).toBeGreaterThan(month.expense);
  },
);
