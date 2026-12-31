import { expect, test } from "vitest";
import {
  filtersFor,
  foundFor,
  isRangeReversed,
  rangeLabel,
  rangeOf,
} from "./search-filters";
import type { SearchItem } from "./search-item";

const TODAY = "2027-01-14";

test.each([
  ["month", TODAY, { from: "2027-01-01", to: "2027-01-31" }, "1/1〜1/31"],
  ["year", TODAY, { from: "2027-01-01", to: "2027-12-31" }, "2027/1/1〜12/31"],
  [
    "past-year",
    TODAY,
    { from: "2026-01-15", to: "2027-01-14" },
    "2026/1/15〜2027/1/14",
  ],
  // うるう日の1年前は、2月28日と数える。
  [
    "past-year",
    "2028-02-29",
    { from: "2027-03-01", to: "2028-02-29" },
    "2027/3/1〜2028/2/29",
  ],
] as const)("%sは、%sから見た期間になる", (period, today, range, label) => {
  expect(rangeOf({ period }, today)).toEqual(range);
  expect(rangeLabel(range, today)).toBe(label);
});

test("選んだ日付は、片方だけでもよい", () => {
  expect(rangeOf({ from: "2026-04-01" }, TODAY)).toEqual({
    from: "2026-04-01",
  });
  expect(rangeLabel({ from: "2026-04-01" }, TODAY)).toBe("2026/4/1〜");
  expect(rangeLabel({ to: "2026-04-01" }, TODAY)).toBe("〜2026/4/1");
  expect(isRangeReversed({ from: "2026-04-01" })).toBe(false);
  expect(isRangeReversed({ from: "2026-04-02", to: "2026-04-01" })).toBe(true);
  expect(isRangeReversed({ from: "2026-04-01", to: "2026-04-01" })).toBe(false);
});

test("種類に関係するカテゴリの条件だけを使う", () => {
  const filters = {
    member: "m1",
    eventCategories: ["c1"],
    entryCategories: ["c2"],
  };
  expect(filtersFor(undefined, filters)).toEqual(filters);
  expect(filtersFor("event", filters)).toEqual({
    member: "m1",
    eventCategories: ["c1"],
  });
  expect(filtersFor("todo", filters)).toEqual({ member: "m1" });
  expect(filtersFor("account-book", filters)).toEqual({
    member: "m1",
    entryCategories: ["c2"],
  });
});

const items = (key: string) => [{ key }] as SearchItem[];
const found = {
  event: items("予定"),
  todo: items("Todo"),
  "account-book": items("明細"),
};
const keys = (...args: Parameters<typeof foundFor>) =>
  foundFor(...args)?.map(({ key }) => key);

test("すべての種類でカテゴリを選ぶと、そのカテゴリがある種類だけを出す", () => {
  expect(keys(undefined, found, {})).toEqual(["予定", "Todo", "明細"]);
  expect(keys(undefined, found, { eventCategories: ["c1"] })).toEqual(["予定"]);
  expect(keys(undefined, found, { entryCategories: ["c2"] })).toEqual(["明細"]);
  expect(
    keys(undefined, found, {
      eventCategories: ["c1"],
      entryCategories: ["c2"],
    }),
  ).toEqual(["予定", "明細"]);
  expect(keys("todo", found, { entryCategories: ["c2"] })).toEqual(["Todo"]);
});
