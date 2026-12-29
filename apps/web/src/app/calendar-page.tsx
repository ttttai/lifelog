import { type Group, toYearMonth } from "@lifelog/contract";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { LoadErrorNotice } from "../components/load-error";
import { CalendarScreen } from "../features/calendar/calendar-screen";
import { countInMonth, eventItems } from "../features/events/event-items";
import { useMonthEvents } from "../features/events/use-events";
import { useToday } from "../lib/use-today";
import type { CalendarSearch } from "./calendar-search";

// URLと日付から表示するものを決めて、カレンダーに渡す。
export function CalendarPage({ group }: { group: Group }) {
  const search = useSearch({ from: "__root__" });
  const navigate = useNavigate();
  const today = useToday();
  // 指定がなければ当月。知らないメンバーは全体として扱う。
  const month = search.month ?? toYearMonth(today);
  const member = group.members.find(({ id }) => id === search.member)?.id;
  const events = useMonthEvents(group.id, month);
  const items =
    events.data &&
    eventItems(events.data.events, { month, members: group.members, member });
  const showsEvents = search.view !== "account-book";
  // 試し直している間も、押したボタンが消えないように出したままにする。
  // この月を開く前の、先読みの失敗は数えない。
  const failed =
    events.isError || (events.isPending && events.isFetchedAfterMount);
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: (current: CalendarSearch) => CalendarSearch) =>
    navigate({
      to: "/",
      search: (current) => ({ ...current, ...changed(current) }),
      replace: true,
    });

  // Todoの件数と金額は、5段階目以降で集計して渡す。
  return (
    <CalendarScreen
      month={month}
      today={today}
      member={member}
      view={search.view}
      group={group}
      items={(showsEvents && items) || []}
      events={items && countInMonth(items, month)}
      notice={
        showsEvents &&
        failed && (
          <LoadErrorNotice
            retrying={events.isFetching}
            onRetry={() => events.refetch()}
          />
        )
      }
      onMonthChange={(update) =>
        change((current) => ({ month: update(current.month) }))
      }
      onMemberChange={(member) => change(() => ({ member }))}
      onViewChange={(view) => change(() => ({ view }))}
    />
  );
}
