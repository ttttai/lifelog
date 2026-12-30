import { totalsOf } from "@lifelog/contract";
import { expect, test } from "vitest";
import { sampleEntry } from "../../test-api";
import { categoryBreakdown, shareLabel } from "./breakdown";

const category = (name: string) =>
  ({ id: `id-${name}`, name, color: "green" }) as const;
const expense = (name: string, m1: number, m2: number) =>
  sampleEntry({
    amount: m1 + m2,
    category: category(name),
    splitMethod: "custom",
    shares: [
      { memberId: "m1", amount: m1 },
      { memberId: "m2", amount: m2 },
    ],
  });
const income = (name: string, amount: number, memberId: string) =>
  sampleEntry({
    kind: "income",
    amount,
    memberId,
    category: category(name),
    splitMethod: null,
    shares: [],
  });
const entries = [
  expense("食費", 1000, 1000),
  income("その他", 5000, "m2"),
  expense("住居", 49_000, 49_000),
  expense("本", 2500, 0),
  income("給与", 260_000, "m1"),
  expense("食費", 600, 0),
  expense("交通", 0, 2600),
  income("給与", 250_000, "m2"),
];
const listed = (member?: string) =>
  categoryBreakdown(entries, member).map(
    ({ kind, category, amount }) => `${kind} ${category.name} ${amount}`,
  );

test("カテゴリごとに合計し、支出、収入の順に、それぞれ金額の多い順に並べる", () => {
  expect(listed()).toEqual([
    "expense 住居 98000",
    // 同じ金額なら、名前の順。
    "expense 交通 2600",
    "expense 食費 2600",
    "expense 本 2500",
    "income 給与 510000",
    "income その他 5000",
  ]);
});

test("メンバーを選ぶと、支出は負担額、収入は受け取った額になり、0円は含めない", () => {
  expect(listed("m1")).toEqual([
    "expense 住居 49000",
    "expense 本 2500",
    "expense 食費 1600",
    "income 給与 260000",
  ]);
  expect(listed("m2")).toEqual([
    "expense 住居 49000",
    "expense 交通 2600",
    "expense 食費 1000",
    "income 給与 250000",
    "income その他 5000",
  ]);
});

test("名前も金額も同じカテゴリは、番号の順に並べる", () => {
  const same = ["b", "a"].map((id) =>
    sampleEntry({ category: { id, name: "本", color: "red" } }),
  );

  expect(categoryBreakdown(same).map(({ category }) => category.id)).toEqual([
    "a",
    "b",
  ]);
});

test.each([undefined, "m1", "m2"])(
  "カテゴリの金額を足すと、合計と同じになる: %s",
  (member) => {
    const sum = (kind: string) =>
      categoryBreakdown(entries, member)
        .filter((item) => item.kind === kind)
        .reduce((total, { amount }) => total + amount, 0);
    const { expense, income } = totalsOf(entries, member);

    expect([sum("expense"), sum("income")]).toEqual([expense, income]);
  },
);

test("割合は、残りがあれば99%まで、金額があれば「1%未満」からにする", () => {
  expect(shareLabel(1, 3)).toBe("33%");
  expect(shareLabel(5, 5)).toBe("100%");
  expect(shareLabel(999, 1000)).toBe("99%");
  expect(shareLabel(1, 100)).toBe("1%");
  expect(shareLabel(9, 1000)).toBe("1%未満");
});
