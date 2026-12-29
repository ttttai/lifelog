import {
  type AccountBookEntry,
  type Group,
  toYearMonth,
} from "@lifelog/contract";
import { useQueries } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { AccountBookScreen } from "../features/account-book/account-book-screen";
import { useMonthEntries } from "../features/account-book/use-account-book";
import { categoriesQuery } from "../features/categories/category-queries";
import { hasFailed } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import type { AccountBookSearch } from "./account-book-search";
import { type CalendarSearch, dayToAdd } from "./calendar-search";
import { withGroup } from "./with-group";

/** 絞り込むカテゴリ。その月に記録がなくても名前を出せるように、設定からも探す。 */
function useFilterCategory(
  group: Group,
  id: string | undefined,
  entries: AccountBookEntry[] | undefined,
) {
  const queries = useQueries({
    queries: (["expense", "income"] as const).map((kind) => ({
      ...categoriesQuery(group.id, kind),
      enabled: id !== undefined,
    })),
  });
  const category =
    entries?.find((entry) => entry.category.id === id)?.category ??
    queries
      .flatMap(({ data }) => data?.categories ?? [])
      .find((each) => each.id === id);
  const isSearching = id !== undefined && !category;
  return {
    category: id === undefined ? undefined : category,
    /** 見つからず、まだ読めていないもの。すべて読めていれば、知らないカテゴリ。 */
    unread: isSearching ? queries.filter(({ data }) => !data) : [],
  };
}

// URLと日付から表示するものを決めて、家計簿に渡す。
export const AccountBook = withGroup(function AccountBook({ group }) {
  const search = useSearch({ from: "/account-book" });
  const navigate = useNavigate();
  const today = useToday();
  // 指定がなければ当月。
  const month = search.month ?? toYearMonth(today);
  const entriesQuery = useMonthEntries(group.id, month, {
    enabled: true,
    prefetch: true,
  });
  // カレンダーと同じ期間を読むので、前後の月の日付も入っている。
  const entries = entriesQuery.data?.entries.filter(
    ({ date }) => toYearMonth(date) === month,
  );
  const { category, unread } = useFilterCategory(
    group,
    search.category,
    entries,
  );
  const failures = [entriesQuery, ...unread].filter(hasFailed);
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (
    changed: (
      current: CalendarSearch & AccountBookSearch,
    ) => CalendarSearch & AccountBookSearch,
  ) =>
    navigate({
      to: "/account-book",
      search: (current) => ({ ...current, ...changed(current) }),
      replace: true,
    });

  return (
    <AccountBookScreen
      month={month}
      today={today}
      group={group}
      // 知らないメンバーは全体として扱う。
      member={group.members.find(({ id }) => id === search.member)?.id}
      tab={search.tab}
      category={category}
      findingCategory={unread.length > 0}
      entries={entries}
      addDay={dayToAdd(month, today)}
      failure={
        failures.length > 0
          ? {
              retrying: failures.some(({ isFetching }) => isFetching),
              onRetry: async () => {
                const results = await Promise.all(
                  failures.map(({ refetch }) => refetch()),
                );
                return { isError: results.some(({ isError }) => isError) };
              },
            }
          : undefined
      }
      onMonthChange={(update) =>
        change((current) => ({ month: update(current.month) }))
      }
      onMemberChange={(member) => change(() => ({ member }))}
      onTabChange={(tab) => change(() => ({ tab, category: undefined }))}
      onCategoryClear={() => change(() => ({ category: undefined }))}
    />
  );
});
