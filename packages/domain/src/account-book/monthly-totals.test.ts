import { expect, test } from "vitest";
import { monthlyTotals, sumTotals, totalsUntil } from "./monthly-totals";

const expense = (date: string, mine: number, partners: number) => ({
  kind: "expense" as const,
  date,
  amount: mine + partners,
  memberId: null,
  shares: [
    { memberId: "m1", amount: mine },
    { memberId: "m2", amount: partners },
  ],
});
const income = (date: string, memberId: string, amount: number) => ({
  kind: "income" as const,
  date,
  amount,
  memberId,
  shares: [],
});

test("12か月分を並べ、メンバーは負担額と受け取った額で数える", () => {
  const months = monthlyTotals(
    [
      expense("2026-01-01", 100, 50),
      expense("2026-01-31", 10, 0),
      income("2026-01-25", "m2", 1000),
      income("2026-12-31", "m1", 7),
      income("2027-01-01", "m1", 9999),
    ],
    2026,
    ["m1", "m2"],
  );
  expect(months.map(({ month }) => month)).toEqual([
    "2026-01",
    "2026-02",
    "2026-03",
    "2026-04",
    "2026-05",
    "2026-06",
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
  ]);
  expect(months[0]).toEqual({
    month: "2026-01",
    all: { expense: 160, income: 1000 },
    members: [
      { memberId: "m1", expense: 110, income: 0 },
      { memberId: "m2", expense: 50, income: 1000 },
    ],
  });
  expect(months[1]?.all).toEqual({ expense: 0, income: 0 });
  expect(months[11]?.all).toEqual({ expense: 0, income: 7 });
});

test("今月までの合計を、全体か1人の分で足す", () => {
  const months = monthlyTotals(
    [
      expense("2026-01-01", 100, 50),
      income("2026-02-28", "m2", 1000),
      expense("2026-03-01", 9999, 0),
    ],
    2026,
    ["m1", "m2"],
  );
  const all = totalsUntil(months, "2026-02");
  expect(all).toEqual([
    { month: "2026-01", expense: 150, income: 0, balance: -150 },
    { month: "2026-02", expense: 0, income: 1000, balance: 1000 },
  ]);
  expect(sumTotals(all)).toEqual({ expense: 150, income: 1000, balance: 850 });
  const own = (memberId: string) =>
    sumTotals(totalsUntil(months, "2026-02", memberId));
  expect(own("m2")).toEqual({ expense: 50, income: 1000, balance: 950 });
  expect(own("new")).toEqual({ expense: 0, income: 0, balance: 0 });
});
