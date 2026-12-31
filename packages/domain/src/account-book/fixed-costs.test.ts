import { expect, test } from "vitest";
import { addDays } from "../calendar/days";
import type { LocalDate } from "../calendar/month-grid";
import { monthGrid } from "../calendar/month-grid";
import type { FixedCostContent } from "./fixed-cost-rules";
import {
  changesRevisions,
  type FixedCost,
  type FixedCostRevision,
  fixedCostEntries,
  fixedCostEntriesAround,
  isAlreadyChanged,
  isAsCreated,
  type RevisionContent,
  revisionAt,
  revisionOf,
} from "./fixed-costs";

const revision = (
  effectiveMonth: string,
  change: Partial<FixedCostRevision> = {},
): FixedCostRevision => ({
  effectiveMonth,
  amount: 98_000,
  category: { id: "c1", name: "住居", color: "blue" },
  splitMethod: "half",
  shares: [
    { memberId: "a", amount: 49_000 },
    { memberId: "b", amount: 49_000 },
  ],
  dayOfMonth: 27,
  ...change,
});
const cost = (change: Partial<FixedCost> = {}): FixedCost => ({
  id: "f1",
  name: "家賃",
  endMonth: null,
  version: 1,
  revisions: [revision("2027-01")],
  ...change,
});
const onDay = (dayOfMonth: number, change: Partial<FixedCost> = {}) =>
  cost({ revisions: [revision("2020-01", { dayOfMonth })], ...change });
const dates = (fixedCost: FixedCost, from: LocalDate, to: LocalDate) =>
  fixedCostEntries([fixedCost], { from, to }).map(({ date }) => date);

test("固定費を、支出の明細と同じ形にする", () => {
  expect(
    fixedCostEntries([cost()], { from: "2027-01-01", to: "2027-01-31" }),
  ).toEqual([
    {
      source: { type: "fixedCost", id: "f1", name: "家賃" },
      kind: "expense",
      date: "2027-01-27",
      amount: 98_000,
      memberId: null,
      category: { id: "c1", name: "住居", color: "blue" },
      splitMethod: "half",
      shares: [
        { memberId: "a", amount: 49_000 },
        { memberId: "b", amount: 49_000 },
      ],
      note: null,
    },
  ]);
});

test.each([
  ["2月", "2027-02-01", "2027-02-28", "2027-02-28"],
  ["うるう年の2月", "2028-02-01", "2028-02-29", "2028-02-29"],
  ["4月", "2027-04-01", "2027-04-30", "2027-04-30"],
  ["12月", "2027-12-01", "2027-12-31", "2027-12-31"],
])("31日の固定費は、日付のない月では月末になる: %s", (_, from, to, date) => {
  expect(dates(onDay(31), from, to)).toEqual([date]);
});

test("年をまたぐ42日の表には、それぞれの月の分が1回ずつ出る", () => {
  const grid = monthGrid("2027-01");
  const [from, to] = [grid[0] as string, grid.at(-1) as string];
  expect([from, to]).toEqual(["2026-12-27", "2027-02-06"]);

  expect(dates(onDay(31), from, to)).toEqual(["2026-12-31", "2027-01-31"]);
  expect(dates(onDay(1), from, to)).toEqual(["2027-01-01", "2027-02-01"]);
  expect(dates(onDay(27), from, to)).toEqual(["2026-12-27", "2027-01-27"]);
});

test("期間の両端の日を含む", () => {
  expect(dates(onDay(10), "2027-01-10", "2027-02-10")).toEqual([
    "2027-01-10",
    "2027-02-10",
  ]);
  expect(dates(onDay(10), "2027-01-11", "2027-02-09")).toEqual([]);
});

test("期間の途中で始まり、変わり、終わる", () => {
  const rent = cost({
    endMonth: "2027-04",
    revisions: [
      revision("2027-02"),
      revision("2027-03", { amount: 100_000, dayOfMonth: 5 }),
    ],
  });

  expect(
    fixedCostEntries([rent], { from: "2027-01-31", to: "2027-05-10" }).map(
      ({ date, amount }) => [date, amount],
    ),
  ).toEqual([
    ["2027-02-27", 98_000],
    ["2027-03-05", 100_000],
    ["2027-04-05", 100_000],
  ]);
});

test("カレンダーの最後の月より後には出さない", () => {
  expect(dates(onDay(31), "2099-12-01", "2100-01-31")).toEqual(["2099-12-31"]);
  expect(dates(onDay(31), "9999-12-01", "9999-12-31")).toEqual([]);
});

test("日付の順に並び、同じ日は渡した順のままになる", () => {
  const costs = [
    onDay(5, { id: "f1" }),
    onDay(3, { id: "f3", name: "b" }),
    onDay(3, { id: "f2", name: "a" }),
  ];
  expect(
    fixedCostEntries(costs, { from: "2027-01-01", to: "2027-01-31" }).map(
      ({ source }) => source.id,
    ),
  ).toEqual(["f3", "f2", "f1"]);
});

test("1日ずつ調べた結果と同じになり、1か月に2回出ない", () => {
  const costs = [1, 15, 28, 29, 30, 31].flatMap((dayOfMonth) => [
    onDay(dayOfMonth, { id: `always-${dayOfMonth}` }),
    cost({
      id: `changing-${dayOfMonth}`,
      endMonth: "2029-02",
      revisions: [
        revision("2027-02", { dayOfMonth }),
        revision("2027-04", { dayOfMonth: 32 - dayOfMonth, amount: 2 }),
        revision("2028-02", { dayOfMonth, amount: 3 }),
        revision("2028-12", { dayOfMonth: 1, amount: 4 }),
      ],
    }),
  ]);
  // 本体と同じ計算を使わずに、その日が該当するかを直接調べる。
  const amountOn = (fixedCost: FixedCost, date: LocalDate) => {
    const month = date.slice(0, 7);
    if (fixedCost.endMonth && month > fixedCost.endMonth) return undefined;
    let found: FixedCostRevision | undefined;
    for (const each of fixedCost.revisions) {
      if (each.effectiveMonth <= month) found = each;
    }
    if (!found) return undefined;
    const day = Number(date.slice(8));
    const isLastDay = addDays(date, 1).slice(0, 7) !== month;
    return day === found.dayOfMonth || (isLastDay && day < found.dayOfMonth)
      ? found.amount
      : undefined;
  };

  const expected = new Map<string, [LocalDate, number][]>();
  for (const each of costs) {
    const found: [LocalDate, number][] = [];
    for (
      let date = "2026-11-01";
      date < "2030-01-01";
      date = addDays(date, 1)
    ) {
      const amount = amountOn(each, date);
      if (amount !== undefined) found.push([date, amount]);
    }
    const months = found.map(([date]) => date.slice(0, 7));
    expect(new Set(months).size).toBe(months.length);
    expected.set(each.id, found);
  }

  let checked = 0;
  for (
    let from = "2026-11-01", step = 0;
    from < "2029-09-01";
    from = addDays(from, 1), step += 1
  ) {
    // 1日から100日までの長さを、順に試す。
    const to = addDays(from, (step * 37) % 100);
    const entries = Map.groupBy(
      fixedCostEntries(costs, { from, to }),
      ({ source }) => source.id,
    );
    for (const { id } of costs) {
      const actual = (entries.get(id) ?? []).map(({ date, amount }) => [
        date,
        amount,
      ]);
      expect(actual, `${id} ${from} ${to}`).toEqual(
        expected.get(id)?.filter(([date]) => date >= from && date <= to),
      );
      checked += actual.length;
    }
  }
  expect(checked).toBeGreaterThan(1000);
});

test("その月の内容は、その月以前で最も新しい変更になる", () => {
  const rent = cost({
    endMonth: "2027-06",
    revisions: [revision("2027-01"), revision("2027-04", { amount: 100_000 })],
  });
  const amountAt = (month: string) => revisionAt(rent, month)?.amount;

  expect(amountAt("2026-12")).toBeUndefined();
  expect(amountAt("2027-01")).toBe(98_000);
  expect(amountAt("2027-03")).toBe(98_000);
  expect(amountAt("2027-04")).toBe(100_000);
  expect(amountAt("2027-06")).toBe(100_000);
  expect(amountAt("2027-07")).toBeUndefined();
});

const contentOf = (
  effectiveMonth: string,
  { category, ...rest }: FixedCostRevision = revision(effectiveMonth),
): RevisionContent => ({ ...rest, categoryId: category.id, effectiveMonth });

test("保存する内容の負担額は、今のメンバーで決め、使えない分け方は断る", () => {
  const content = {
    name: "家賃",
    amount: 98_000,
    categoryId: "c1",
    split: { method: "half" } as const,
    dayOfMonth: 27,
  };
  expect(revisionOf(content, "2027-04", ["a", "b"])).toEqual(
    contentOf("2027-04"),
  );
  expect(revisionOf(content, "2027-04", ["a"])).toBeUndefined();
});

test("その月と同じ内容なら、後の変更や終わりがあっても、履歴を変えない", () => {
  const raised = cost({
    revisions: [revision("2027-01"), revision("2027-04", { amount: 1 })],
  });

  expect(changesRevisions(cost(), contentOf("2027-01"))).toBe(false);
  expect(changesRevisions(cost(), contentOf("2027-05"))).toBe(false);
  for (const endMonth of [null, "2027-03"]) {
    for (const month of ["2027-01", "2027-03"]) {
      expect(changesRevisions({ ...raised, endMonth }, contentOf(month))).toBe(
        false,
      );
    }
  }
  // 4月からは、金額が違う。
  expect(changesRevisions(raised, contentOf("2027-04"))).toBe(true);
});

test("割り勘で余る1円の負担が前と違っても、金額が同じなら同じとみなす", () => {
  // 前は、払った人が1円多く負担していた。
  const before = cost({
    revisions: [
      revision("2027-01", {
        amount: 98_001,
        shares: [
          { memberId: "a", amount: 49_000 },
          { memberId: "b", amount: 49_001 },
        ],
      }),
    ],
  });
  const next = (amount: number, a: number, b: number): RevisionContent => ({
    ...contentOf("2027-05"),
    amount,
    shares: [
      { memberId: "a", amount: a },
      { memberId: "b", amount: b },
    ],
  });

  expect(changesRevisions(before, next(98_001, 49_001, 49_000))).toBe(false);
  expect(changesRevisions(before, next(98_002, 49_001, 49_001))).toBe(true);
});

test("相手が参加する前の内容は、参加した後に0円の負担が増えても同じとみなす", () => {
  const before = cost({
    revisions: [
      revision("2027-01", {
        splitMethod: "single",
        shares: [{ memberId: "a", amount: 98_000 }],
      }),
    ],
  });
  const after = (a: number, b: number): RevisionContent => ({
    ...contentOf("2027-05"),
    splitMethod: "single",
    shares: [
      { memberId: "a", amount: a },
      { memberId: "b", amount: b },
    ],
  });

  expect(changesRevisions(before, after(98_000, 0))).toBe(false);
  expect(changesRevisions(before, after(0, 98_000))).toBe(true);
});

test.each<[string, Partial<RevisionContent>]>([
  ["金額", { amount: 1 }],
  ["カテゴリ", { categoryId: "c2" }],
  ["分け方", { splitMethod: "custom" }],
  [
    "負担額",
    {
      splitMethod: "custom",
      shares: [
        { memberId: "a", amount: 48_000 },
        { memberId: "b", amount: 50_000 },
      ],
    },
  ],
  ["日付", { dayOfMonth: 28 }],
])("%sが違えば、変更の履歴を足す", (_, change) => {
  expect(changesRevisions(cost(), { ...contentOf("2027-05"), ...change })).toBe(
    true,
  );
});

const sent = {
  name: "家賃",
  amount: 98_000,
  categoryId: "c1",
  split: { method: "half" as const },
  dayOfMonth: 27,
};
const differences: Partial<FixedCostContent>[] = [
  { name: "部屋代" },
  { amount: 1 },
  { categoryId: "c2" },
  { split: { method: "single", memberId: "a" } },
  { dayOfMonth: 28 },
];

test("作ったままの固定費は、送った内容と同じとみなす", () => {
  const draft = { ...sent, startMonth: "2027-01" };

  expect(isAsCreated(cost(), draft)).toBe(true);
  for (const change of differences) {
    expect(isAsCreated(cost(), { ...draft, ...change })).toBe(false);
  }
  expect(isAsCreated(cost(), { ...draft, startMonth: "2027-02" })).toBe(false);
  expect(isAsCreated(cost({ endMonth: "2027-03" }), draft)).toBe(false);
  const changedLater = cost({
    revisions: [revision("2027-01"), revision("2027-04", { amount: 1 })],
  });
  expect(isAsCreated(changedLater, draft)).toBe(false);
});

test("選んだ月の内容がすでに同じなら、変更は済んでいるとみなす", () => {
  const changed = cost({
    revisions: [
      revision("2027-01", { amount: 1 }),
      revision("2027-04"),
      revision("2027-08", { amount: 2 }),
    ],
  });
  const change = { ...sent, effectiveMonth: "2027-04" };

  expect(isAlreadyChanged(changed, change)).toBe(true);
  for (const difference of differences) {
    expect(isAlreadyChanged(changed, { ...change, ...difference })).toBe(false);
  }
  for (const effectiveMonth of ["2026-12", "2027-01", "2027-08"]) {
    expect(isAlreadyChanged(changed, { ...change, effectiveMonth })).toBe(
      false,
    );
  }
});

const searched = (
  costs: FixedCost[],
  change: Partial<Parameters<typeof fixedCostEntriesAround>[1]> = {},
) =>
  fixedCostEntriesAround(costs, {
    from: "2000-01-01",
    to: "2099-12-31",
    today: "2027-03-15",
    ...change,
  }).map(({ source, date }) => `${source.id} ${date}`);

test("検索では、これまでのすべての月と、次の1回だけを返す", () => {
  expect(searched([cost()])).toEqual([
    "f1 2027-01-27",
    "f1 2027-02-27",
    "f1 2027-03-27",
  ]);
  expect(searched([cost()], { today: "2027-03-27" })).toHaveLength(3);
  expect(searched([cost()], { today: "2027-03-28" })).toEqual([
    "f1 2027-01-27",
    "f1 2027-02-27",
    "f1 2027-03-27",
    "f1 2027-04-27",
  ]);
});

test("検索では、まだ始まらない固定費は最初の月だけを、終わった固定費はこれまでの分だけを返す", () => {
  const later = cost({ id: "f2", revisions: [revision("2030-05")] });
  const ended = cost({ id: "f3", endMonth: "2027-02" });
  expect(searched([later, ended])).toEqual([
    "f3 2027-01-27",
    "f3 2027-02-27",
    "f2 2030-05-27",
  ]);
});

test("検索では、期間に入る分だけを返す", () => {
  expect(searched([cost()], { from: "2027-02-01", to: "2027-02-28" })).toEqual([
    "f1 2027-02-27",
  ]);
  expect(searched([cost()], { from: "2027-08-01", to: "2027-09-30" })).toEqual([
    "f1 2027-08-27",
  ]);
});
