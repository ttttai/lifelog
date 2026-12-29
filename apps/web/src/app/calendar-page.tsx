import { type Group, isCalendarDate, toYearMonth } from "@lifelog/contract";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { LoadErrorNotice } from "../components/load-error";
import { buttonVariants } from "../components/ui/button";
import { CalendarScreen } from "../features/calendar/calendar-screen";
import { DaySheet } from "../features/calendar/day-sheet";
import { DayEvents } from "../features/events/day-events";
import { countInMonth, eventItems } from "../features/events/event-items";
import { useMonthEvents } from "../features/events/use-events";
import { hasFailed } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import { type CalendarSearch, monthWithDay } from "./calendar-search";
import { useDaySheet } from "./use-day-sheet";

// URLと日付から表示するものを決めて、カレンダーに渡す。
export function CalendarPage({ group }: { group: Group }) {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate();
  const today = useToday();
  // 指定がなければ当月。知らないメンバーは全体として扱う。
  const month = monthWithDay(search.month ?? toYearMonth(today), search.day);
  const daySheet = useDaySheet(month, today);
  const member = group.members.find(({ id }) => id === search.member)?.id;
  const events = useMonthEvents(group.id, month);
  const items =
    events.data &&
    eventItems(events.data.events, { month, members: group.members, member });
  const showsEvents = search.view !== "account-book";
  const failed = hasFailed(events);
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: (current: CalendarSearch) => CalendarSearch) =>
    navigate({
      to: "/",
      search: (current) => ({ ...current, ...changed(current) }),
      replace: true,
    });

  // Todoの件数と金額は、5段階目以降で集計して渡す。
  return (
    <>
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
        onDayPress={daySheet.open}
        onMemberChange={(member) => change(() => ({ member }))}
        onViewChange={(view) => change(() => ({ view }))}
      />
      {search.day && (
        <DaySheet
          key={search.day}
          date={search.day}
          onClose={daySheet.close}
          footer={
            // 端の月の表には、予定に使えない日付も出る。
            isCalendarDate(search.day) && (
              <Link
                to="/events/new"
                search={{ day: search.day }}
                className={buttonVariants({ className: "text-[15px]" })}
              >
                ＋ この日に追加
              </Link>
            )
          }
        >
          <DayEvents
            date={search.day}
            events={events.data?.events}
            failed={failed}
            retrying={events.isFetching}
            onRetry={() => events.refetch()}
            members={group.members}
            member={member}
          />
        </DaySheet>
      )}
    </>
  );
}
