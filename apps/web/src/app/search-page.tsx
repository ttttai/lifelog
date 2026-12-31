import { useQuery } from "@tanstack/react-query";
import {
  Link,
  useLocation,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";
import { EntryLink } from "../features/account-book/entry-link";
import {
  entrySearchQuery,
  searchedEntries,
} from "../features/account-book/entry-search";
import { categoriesQuery } from "../features/categories/category-queries";
import {
  eventSearchQuery,
  searchedEvents,
} from "../features/events/event-search";
import { NO_FILTERS } from "../features/search/filter-bar";
import {
  filtersFor,
  hasFilters,
  isRangeReversed,
  rangeOf,
  type SearchFilters,
  type SearchTarget,
} from "../features/search/search-filters";
import type { RenderLink } from "../features/search/search-results";
import { SearchScreen } from "../features/search/search-screen";
import { searchedTodos, todoSearchQuery } from "../features/todos/todo-search";
import { knownMember } from "../lib/member-owner";
import { hasFailed, refetchAll } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import type { SearchParams } from "./search-params";
import { useLeave } from "./use-leave";
import { withGroup } from "./with-group";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 検索の結果を、何件まで出しているか。詳細から戻ったときに、同じ所まで出す。 */
    searchCount?: number;
  }
}

const PATH = "/search";
const PAGE_SIZE = 100;

const renderLink: RenderLink = ({ record, startDate }, props) => {
  switch (record.type) {
    case "event":
      return (
        <Link
          to="/events/$eventId"
          params={{ eventId: record.id }}
          {...props}
        />
      );
    case "todo":
      return (
        <Link
          to="/todos/$todoId/edit"
          params={{ todoId: record.id }}
          {...props}
        />
      );
    default:
      return (
        <EntryLink
          source={{ type: record.type, id: record.id }}
          date={startDate ?? ""}
          {...props}
        />
      );
  }
};

// URLの言葉と種類で探して、結果を画面に渡す。
export const Search = withGroup(function Search({ group }) {
  const { q = "", target, ...search } = useSearch({ from: PATH });
  const count = useLocation({
    select: ({ state }) => state.searchCount ?? PAGE_SIZE,
  });
  const navigate = useNavigate();
  const leave = useLeave();
  const today = useToday();
  const { eventCategories, entryCategories, period, from, to } = search;
  const filters: SearchFilters = {
    member: knownMember(group, search.member),
    eventCategories,
    entryCategories,
    period,
    from,
    to,
  };
  const range = rangeOf(filters, today);
  // 言葉も条件もなければ、すべての記録を読むことになるので、探さない。
  const isSearching = (target: SearchTarget) =>
    !isRangeReversed(range) &&
    (q !== "" || hasFilters(filtersFor(target, filters)));
  const events = useQuery({
    ...eventSearchQuery(group.id, {
      text: q,
      ...range,
      categoryIds: eventCategories,
    }),
    enabled: isSearching("event"),
  });
  const todos = useQuery({
    ...todoSearchQuery(group.id, q),
    enabled: isSearching("todo"),
  });
  const entries = useQuery({
    ...entrySearchQuery(group.id, {
      text: q,
      ...range,
      categoryIds: entryCategories,
    }),
    enabled: isSearching("account-book"),
  });
  const queries = [
    isSearching("event") && events,
    isSearching("todo") && todos,
    isSearching("account-book") && entries,
  ].filter((query) => query !== false);
  const failures = queries.filter(hasFailed);
  const eventKinds = useQuery(categoriesQuery(group.id, "event"));
  const expenseKinds = useQuery(categoriesQuery(group.id, "expense"));
  const incomeKinds = useQuery(categoriesQuery(group.id, "income"));
  const failedKinds = [eventKinds, expenseKinds, incomeKinds].filter(hasFailed);
  const options = {
    members: group.members,
    today,
    member: filters.member,
    ...range,
  };

  // 戻るボタンで入力や切り替えをたどらないように、履歴は置き換える。
  const change = (changed: SearchParams & SearchFilters) =>
    navigate({
      to: PATH,
      search: (current) => ({ ...current, ...changed }),
      replace: true,
    });

  return (
    <SearchScreen
      group={group}
      today={today}
      text={q}
      target={target}
      filters={filters}
      categories={[
        {
          title: "予定",
          key: "eventCategories",
          items: eventKinds.data?.categories,
        },
        {
          title: "支出",
          key: "entryCategories",
          items: expenseKinds.data?.categories,
        },
        {
          title: "収入",
          key: "entryCategories",
          items: incomeKinds.data?.categories,
        },
      ]}
      categoriesFailure={
        failedKinds.length > 0
          ? {
              retrying: failedKinds.some(({ isFetching }) => isFetching),
              onRetry: () => refetchAll(failedKinds),
            }
          : undefined
      }
      found={{
        // 探すのをやめても前の結果が残るので、探しているときだけ渡す。
        ...(isSearching("event") &&
          events.data && {
            event: searchedEvents(events.data.events, options),
          }),
        ...(isSearching("todo") &&
          todos.data && { todo: searchedTodos(todos.data.todos, options) }),
        ...(isSearching("account-book") &&
          entries.data && {
            "account-book": searchedEntries(entries.data.entries, options),
          }),
      }}
      isStale={queries.some(({ isPlaceholderData }) => isPlaceholderData)}
      count={count}
      failure={
        failures.length > 0
          ? {
              retrying: failures.some(({ isFetching }) => isFetching),
              onRetry: () => refetchAll(failures),
            }
          : undefined
      }
      onTextChange={(text) => {
        if (text !== q) change({ q: text || undefined });
      }}
      onTargetChange={(target) => change({ target })}
      onFiltersChange={change}
      onFiltersClear={() => change(NO_FILTERS)}
      onShowMore={() =>
        navigate({
          to: PATH,
          search: true,
          state: { searchCount: count + PAGE_SIZE },
          replace: true,
          resetScroll: false,
        })
      }
      onBack={() => leave()}
      renderLink={renderLink}
    />
  );
});
