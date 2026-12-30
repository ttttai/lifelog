import { describe, expect, test } from "vitest";
import {
  type Current,
  convert,
  type ImportRows,
  type Settings,
} from "../src/convert";
import type { OldExport } from "../src/old-export";
import {
  addExpense,
  addFixedCost,
  current,
  emptyExport,
  oldExport,
  settings,
} from "./fixture";

function rowsOf(
  old: OldExport,
  changes: Partial<Current> = {},
  options: Partial<Settings> = {},
): ImportRows {
  const result = convert(old, current(changes), { ...settings, ...options });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.rows;
}

const problemsOf = (old: OldExport, options: Partial<Settings> = {}) => {
  const result = convert(old, current(), { ...settings, ...options });
  return result.ok ? [] : result.problems;
};

const sharesOf = (rows: ImportRows, id: string) =>
  rows.transactionShares
    .filter((share) => share.transaction_id === id)
    .map(({ member_id, amount }) => [member_id, amount]);

describe("支出と収入", () => {
  test.each([
    { shares: [1000, 0], method: "single" },
    { shares: [0, 1000], method: "single" },
    { shares: [1, 0], method: "single" },
    { shares: [2500, 2500], method: "half" },
    { shares: [2501, 2500], method: "half" },
    { shares: [2500, 2501], method: "half" },
    { shares: [2501, 2499], method: "custom" },
    { shares: [3000, 1000], method: "custom" },
  ] as const)(
    "負担が$sharesなら$methodになり、負担額は変わらない",
    ({ shares: [user1, user2], method }) => {
      const old = emptyExport();
      addExpense(old, "a", [user1, user2]);
      const rows = rowsOf(old);
      expect(rows.transactions[0]?.split_method).toBe(method);
      expect(sharesOf(rows, "a")).toEqual([
        ["user1", user1],
        ["user2", user2],
      ]);
    },
  );

  test("支出の項目を移す", () => {
    const old = emptyExport();
    addExpense(old, "a", [1000, 0], { memo: "昼ごはん" });
    expect(rowsOf(old).transactions).toEqual([
      {
        id: "a",
        group_id: "group",
        kind: "expense",
        member_id: null,
        category_id: "food",
        amount: 1000,
        date: "2026-10-05",
        split_method: "single",
        note: "昼ごはん",
        created_at: "2026-10-05T03:04:05.678Z",
      },
    ]);
  });

  test("収入は受け取った人を移し、負担額を持たない", () => {
    const rows = rowsOf(oldExport());
    expect(rows.transactions.find(({ id }) => id === "income")).toMatchObject({
      kind: "income",
      member_id: "user2",
      split_method: null,
      amount: 8000,
    });
    expect(sharesOf(rows, "income")).toEqual([]);
  });

  test("ほかのグループの記録は入らない", () => {
    const old = emptyExport();
    addExpense(old, "a", [1000, 0], { group_id: "other-group" });
    addFixedCost(old, "b", [1000, 0], { group_id: "other-group" });
    const rows = rowsOf(old);
    expect(rows.transactions).toEqual([]);
    expect(rows.transactionShares).toEqual([]);
    expect(rows.fixedCosts).toEqual([]);
  });

  test("すでにLifeLogにある番号の記録は除く", () => {
    const rows = rowsOf(oldExport(), {
      recordIds: new Set(["single", "electricity"]),
    });
    expect(rows.transactions.map(({ id }) => id)).toEqual([
      "half",
      "custom",
      "income",
    ]);
    expect(sharesOf(rows, "single")).toEqual([]);
    expect(rows.fixedCosts.map(({ id }) => id)).toEqual(["ended"]);
    expect(rows.fixedCostRevisions).toHaveLength(1);
    expect(rows.fixedCostShares).toHaveLength(2);
  });
});

describe("カテゴリ", () => {
  test("同じ名前は今あるカテゴリ、光熱費は水道光熱に入り、残りは後ろに足す", () => {
    const result = convert(oldExport(), current(), settings);
    if (!result.ok) throw new Error("変換できない");
    expect(Object.fromEntries(result.categoryIds)).toEqual({
      "old-food": "food",
      "old-utilities": "utilities",
      "old-travel": "old-travel",
      "old-extra": "old-extra",
    });
    expect(result.rows.categories).toEqual([
      {
        id: "old-extra",
        group_id: "group",
        kind: "income",
        name: "臨時収入",
        color: "fuchsia",
        sort_order: 1,
        hidden_at: null,
      },
      {
        id: "old-travel",
        group_id: "group",
        kind: "expense",
        name: "旅行",
        color: "blue",
        sort_order: 4,
        hidden_at: "2026-11-01T00:00:00.000Z",
      },
    ]);
  });

  test("消したカテゴリも、LifeLogに同じ名前があればそちらに入れて変えない", () => {
    const categories = [
      ...current().categories,
      { id: "travel", kind: "expense" as const, name: "旅行", sortOrder: 9 },
    ];
    const rows = rowsOf(oldExport(), { categories });
    expect(rows.categories.map(({ id }) => id)).toEqual(["old-extra"]);
    expect(
      rows.transactions.find(({ id }) => id === "custom")?.category_id,
    ).toBe("travel");
  });

  test("settings.jsonで、カテゴリを別の名前に移せる", () => {
    const rows = rowsOf(
      oldExport(),
      {},
      { categories: { "expense:旅行": "食費", "income:臨時収入": "給与" } },
    );
    expect(rows.categories).toEqual([]);
    expect(
      rows.transactions.find(({ id }) => id === "custom")?.category_id,
    ).toBe("food");
  });

  test("消したカテゴリと表示中のカテゴリを1つにまとめると、表示中になる", () => {
    const old = emptyExport();
    old.categories.push({
      id: "old-trip",
      group_id: "old-group",
      type: "expense",
      name: "おでかけ",
      color: "sky",
      sort_order: 3,
      archived_at: null,
    });
    const rows = rowsOf(
      old,
      {},
      { categories: { "expense:旅行": "おでかけ" } },
    );
    expect(
      rows.categories.filter(({ kind }) => kind === "expense"),
    ).toMatchObject([{ id: "old-travel", name: "おでかけ", hidden_at: null }]);
  });
});

describe("固定費", () => {
  test("始まる月からの1つの履歴になる", () => {
    const old = emptyExport();
    addFixedCost(old, "a", [3000, 3001], { end_month: "2027-03-01" });
    const rows = rowsOf(old);
    expect(rows.fixedCosts).toEqual([
      { id: "a", group_id: "group", name: "電気", end_month: "2027-03" },
    ]);
    const [revision] = rows.fixedCostRevisions;
    expect(rows.fixedCostRevisions).toEqual([
      {
        id: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        ),
        group_id: "group",
        fixed_cost_id: "a",
        effective_month: "2026-10",
        amount: 6001,
        category_id: "utilities",
        split_method: "half",
        day_of_month: 25,
      },
    ]);
    expect(rows.fixedCostShares).toEqual([
      {
        group_id: "group",
        revision_id: revision?.id,
        member_id: "user1",
        amount: 3000,
      },
      {
        group_id: "group",
        revision_id: revision?.id,
        member_id: "user2",
        amount: 3001,
      },
    ]);
    // 作り直しても同じ番号になる。
    expect(rowsOf(old).fixedCostRevisions).toEqual(rows.fixedCostRevisions);
  });

  test("固定の収入は、固定費にも収入にもならない", () => {
    const rows = rowsOf(oldExport());
    expect(rows.fixedCosts.map(({ id }) => id)).toEqual([
      "electricity",
      "ended",
    ]);
    expect(
      rows.transactions
        .filter(({ kind }) => kind === "income")
        .map(({ id }) => id),
    ).toEqual(["income"]);
  });
});

describe("変換できない記録", () => {
  test("すべての理由を出す", () => {
    const old = emptyExport();
    addExpense(old, "too-large", [100_000_000, 0]);
    addExpense(old, "future", [1, 0], { transaction_date: "2100-01-01" });
    addExpense(old, "mismatch", [600, 400], { amount_minor: 1001 });
    addExpense(old, "single-mismatch", [600, 0], { amount_minor: 1000 });
    addExpense(old, "stranger", [1000, 0]);
    old.transaction_allocations.push({
      transaction_id: "stranger",
      member_id: "old-user3",
      amount_minor: 1,
    });
    addFixedCost(old, "old-cost", [1, 0], { start_month: "1999-12-01" });
    addFixedCost(old, "long-cost", [1, 0], { end_month: "2100-01-01" });
    old.categories.push({
      id: "long-name",
      group_id: "old-group",
      type: "expense",
      name: "あ".repeat(21),
      color: "sky",
      sort_order: 9,
      archived_at: null,
    });
    expect(problemsOf(old).map(({ record }) => record)).toEqual([
      `支出のカテゴリ「${"あ".repeat(21)}」`,
      "2026-10-05の支出 100000000円（too-large）",
      "2100-01-01の支出 1円（future）",
      "2026-10-05の支出 1001円（mismatch）",
      "2026-10-05の支出 1000円（single-mismatch）",
      "2026-10-05の支出 1000円（stranger）",
      "固定費「電気」（old-cost）",
      "固定費「電気」（long-cost）",
    ]);
  });

  test("カテゴリが1つの種類で100件を超えたら止める", () => {
    const old = emptyExport();
    for (let i = 0; i < 98; i++) {
      old.categories.push({
        id: `category${i}`,
        group_id: "old-group",
        type: "expense",
        name: `カテゴリ${i}`,
        color: "sky",
        sort_order: 10 + i,
        archived_at: null,
      });
    }
    // 今ある2件、旅行、98件で101件になる。
    expect(problemsOf(old).map(({ record }) => record)).toEqual([
      "支出のカテゴリ",
    ]);
    old.categories.pop();
    expect(problemsOf(old)).toEqual([]);
  });

  test.each<{ name: string; members: Record<string, string> }>([
    { name: "1人だけ", members: { "old-user1": "user1" } },
    {
      name: "二人とも同じ人",
      members: { "old-user1": "user1", "old-user2": "user1" },
    },
    {
      name: "空のまま",
      members: { "old-user1": "user1", "old-user2": "" },
    },
    {
      name: "LifeLogにいない人",
      members: { "old-user1": "user1", "old-user2": "user3" },
    },
    {
      name: "わが家計にいない人",
      members: { "old-user1": "user1", "old-user9": "user2" },
    },
  ])("メンバーの対応が正しくなければ止める: $name", ({ members }) => {
    expect(problemsOf(emptyExport(), { members })).toMatchObject([
      { record: "settings.json" },
    ]);
  });

  test("グループの番号が「わが家計」になければ止める", () => {
    expect(problemsOf(emptyExport(), { oldGroupId: "missing" })).toMatchObject([
      { record: "settings.json" },
    ]);
  });
});
