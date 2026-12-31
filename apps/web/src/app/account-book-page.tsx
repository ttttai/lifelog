import {
  type AccountBookEntry,
  type Group,
  toYearMonth,
} from "@lifelog/contract";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AccountBookScreen } from "../features/account-book/account-book-screen";
import { budgetsQuery } from "../features/account-book/budget-queries";
import { fixedCostsQuery } from "../features/account-book/fixed-cost-queries";
import { useMonthEntries } from "../features/account-book/use-account-book";
import { AssetCard } from "../features/assets/asset-card";
import { categoriesQuery } from "../features/categories/category-queries";
import { StatisticsCard } from "../features/statistics/statistics-card";
import { knownMember } from "../lib/member-owner";
import { hasFailed, refetchAll } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import { dayToAdd, shownMonth } from "./calendar-search";
import { useAccountBookSearch } from "./use-account-book-search";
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
  const entry = entries?.find(({ category }) => category.id === id);
  const category =
    (entry && { ...entry.category, kind: entry.kind }) ??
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
  const { search, change } = useAccountBookSearch();
  const today = useToday();
  const month = shownMonth(search, today);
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
  const showsFixedCosts = search.tab === "fixed-costs";
  const costsQuery = useQuery({
    ...fixedCostsQuery(group.id),
    enabled: showsFixedCosts,
  });
  const showsBudget = search.tab === "budget";
  const budgetQuery = useQuery({
    ...budgetsQuery(group.id),
    enabled: showsBudget,
  });
  const failures = [
    entriesQuery,
    ...unread,
    ...(showsFixedCosts ? [costsQuery] : []),
    ...(showsBudget ? [budgetQuery] : []),
  ].filter(hasFailed);

  const member = knownMember(group, search.member);
  return (
    <AccountBookScreen
      month={month}
      today={today}
      group={group}
      member={member}
      tab={search.tab}
      category={category}
      findingCategory={unread.length > 0}
      entries={entries}
      fixedCosts={costsQuery.data?.fixedCosts}
      budgets={budgetQuery.data?.budgets}
      addDay={dayToAdd(month, today)}
      failure={
        failures.length > 0
          ? {
              retrying: failures.some(({ isFetching }) => isFetching),
              onRetry: () => refetchAll(failures),
            }
          : undefined
      }
      cards={
        <>
          <AssetCard group={group} month={month} member={member} />
          <StatisticsCard />
        </>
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
