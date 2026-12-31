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
import {
  eventSearchQuery,
  searchedEvents,
} from "../features/events/event-search";
import type { RenderLink } from "../features/search/search-results";
import { SearchScreen } from "../features/search/search-screen";
import { searchedTodos, todoSearchQuery } from "../features/todos/todo-search";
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
  const { q = "", target } = useSearch({ from: PATH });
  const count = useLocation({
    select: ({ state }) => state.searchCount ?? PAGE_SIZE,
  });
  const navigate = useNavigate();
  const leave = useLeave();
  const today = useToday();
  const enabled = q !== "";
  const events = useQuery({ ...eventSearchQuery(group.id, q), enabled });
  const todos = useQuery({ ...todoSearchQuery(group.id, q), enabled });
  const entries = useQuery({ ...entrySearchQuery(group.id, q), enabled });
  const queries = [events, todos, entries];
  const failures = queries.filter(hasFailed);
  const options = { members: group.members, today };

  // 戻るボタンで入力や切り替えをたどらないように、履歴は置き換える。
  const change = (changed: SearchParams) =>
    navigate({
      to: PATH,
      search: (current) => ({ ...current, ...changed }),
      replace: true,
    });

  return (
    <SearchScreen
      myMemberId={group.myMemberId}
      today={today}
      text={q}
      target={target}
      found={{
        event: events.data && searchedEvents(events.data.events, options),
        todo: todos.data && searchedTodos(todos.data.todos, options),
        "account-book":
          entries.data && searchedEntries(entries.data.entries, options),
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
