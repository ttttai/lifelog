import { expect, test } from "vitest";
import type { SearchItem } from "./search-item";
import { searchSections, takeSections } from "./search-sections";

const TODAY = "2027-01-14";

const item = (
  title: string,
  startDate: string | null,
  endDate = startDate,
): SearchItem => ({
  key: title,
  record: { type: "event", id: title },
  title,
  details: "予定",
  startDate,
  endDate,
});
const sections = (items: SearchItem[]) =>
  searchSections(items, TODAY).map(
    ({ title, items }) => `${title}: ${items.map((each) => each.title)}`,
  );

test("これからは近い順、これまでは新しい順に並べ、前の年は年で分ける", () => {
  expect(
    sections([
      item("去年の夏", "2026-07-08"),
      item("先週", "2027-01-06"),
      item("来年", "2028-01-10"),
      item("おととし", "2025-03-01"),
      item("締切なし", null),
      item("来月", "2027-02-05"),
      item("元日", "2027-01-01"),
      item("去年の冬", "2026-12-20"),
    ]),
  ).toEqual([
    "これから: 来月,来年",
    "締切なし: 締切なし",
    "これまで: 先週,元日",
    "2026年: 去年の冬,去年の夏",
    "2025年: おととし",
  ]);
});

test("今日と、今日続いているものは、これからに入れる", () => {
  expect(
    sections([
      item("今日", TODAY),
      item("今日まで", "2027-01-12", TODAY),
      item("昨日まで", "2027-01-10", "2027-01-13"),
    ]),
  ).toEqual(["これから: 今日まで,今日", "これまで: 昨日まで"]);
});

test("同じ日のものは、渡した順のままにする", () => {
  expect(
    sections([
      item("予定", "2027-02-05"),
      item("前の予定", "2027-01-05"),
      item("Todo", "2027-02-05"),
      item("前のTodo", "2027-01-05"),
    ]),
  ).toEqual(["これから: 予定,Todo", "これまで: 前の予定,前のTodo"]);
});

test("見出しをまたいで、先頭から決めた件数だけにする", () => {
  const all = searchSections(
    [
      item("a", "2027-02-01"),
      item("b", "2027-02-02"),
      item("c", "2027-01-02"),
      item("d", "2027-01-01"),
      item("e", "2026-01-01"),
    ],
    TODAY,
  );
  expect(
    takeSections(all, 3).map(({ items }) => items.map(({ title }) => title)),
  ).toEqual([["a", "b"], ["c"]]);
  expect(takeSections(all, 9)).toEqual(all);
});
