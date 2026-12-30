import { type Group, isCalendarDate } from "@lifelog/contract";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { LoadErrorNotice } from "../components/load-error";
import { NoticeStack } from "../components/saved-notice";
import { buttonVariants } from "../components/ui/button";
import { DayTotalLabel } from "../features/account-book/day-total-label";
import { dayTotals, monthTotals } from "../features/account-book/day-totals";
import { useMonthEntries } from "../features/account-book/use-account-book";
import { CalendarScreen } from "../features/calendar/calendar-screen";
import { DaySheet } from "../features/calendar/day-sheet";
import { countInMonth, eventItems } from "../features/events/event-items";
import { useMonthEvents } from "../features/events/use-events";
import { CompletionFailureNotice } from "../features/todos/completion-notice";
import { countOpenInMonth, todoItems } from "../features/todos/todo-items";
import { useTodoCompletion } from "../features/todos/use-todo-completion";
import { useMonthTodos } from "../features/todos/use-todos";
import { focusHeading } from "../lib/focus-heading";
import { knownMember } from "../lib/member-owner";
import { hasFailed } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import {
  type CalendarSearch,
  monthWithDay,
  shownMonth,
} from "./calendar-search";
import { DayDetails } from "./day-details";
import { NeighborMonth } from "./neighbor-month";
import { useDaySheet } from "./use-day-sheet";

// URLと日付から表示するものを決めて、カレンダーに渡す。
export function CalendarPage({ group }: { group: Group }) {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate();
  const today = useToday();
  const month = monthWithDay(shownMonth(search, today), search.day);
  const daySheet = useDaySheet(month, today);
  const member = knownMember(group, search.member);
  const events = useMonthEvents(group.id, month);
  const todosQuery = useMonthTodos(group.id, month);
  const showsEvents = search.view !== "account-book";
  const entriesQuery = useMonthEntries(group.id, month, {
    enabled: !showsEvents || search.day !== undefined,
    prefetch: !showsEvents,
  });
  // シートを閉じても、保存できなかった理由を失わないように、ここで持つ。
  const completion = useTodoCompletion(group.id);
  // シートの中ではその日の分を、シートがなければすべてを、カレンダーに重ねて出す。
  const shownFailures = completion.failures.filter(
    ({ todo }) => !search.day || todo.dueDate === search.day,
  );
  const completionNotice = shownFailures.length > 0 && (
    <CompletionFailureNotice
      failures={shownFailures}
      onDismiss={() => {
        completion.dismissFailureOf(shownFailures.map(({ todo }) => todo.id));
        // シートの中では、シートに戻る。
        if (!search.day) focusHeading();
      }}
    />
  );
  const todos = todosQuery.data?.todos.map(completion.withPress);
  const items =
    events.data && eventItems(events.data.events, { month, member });
  const entries = entriesQuery.data?.entries;
  const totals = entries && dayTotals(entries, member);
  const dayTotal = search.day && totals?.get(search.day);
  // カレンダーに出しているものだけを知らせる。ほかのものは、シートの中で知らせる。
  const failures = (showsEvents ? [events, todosQuery] : [entriesQuery]).filter(
    hasFailed,
  );
  // 何も読めていないものは、シートの中身の代わりに伝える。
  const dayFailures = [events, todosQuery, entriesQuery].filter(hasFailed);
  const isDayStale =
    dayFailures.length > 0 && dayFailures.every(({ data }) => data);
  const retry = (queries: { refetch: () => unknown }[]) => {
    for (const { refetch } of queries) refetch();
  };
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: (current: CalendarSearch) => CalendarSearch) =>
    navigate({
      to: "/",
      search: (current) => ({ ...current, ...changed(current) }),
      replace: true,
    });

  return (
    <>
      <CalendarScreen
        month={month}
        today={today}
        member={member}
        view={search.view}
        group={group}
        items={
          showsEvents
            ? [...(items ?? []), ...todoItems(todos ?? [], member)]
            : []
        }
        events={items && countInMonth(items, month)}
        openTodos={todos && countOpenInMonth(todos, { month, member })}
        dayTotals={totals}
        monthTotals={entries && monthTotals(entries, month, member)}
        notice={
          <NoticeStack className="absolute inset-x-3 bottom-3 mx-auto max-w-[380px]">
            {failures.length > 0 && (
              <LoadErrorNotice
                retrying={failures.some(({ isFetching }) => isFetching)}
                onRetry={() => retry(failures)}
              />
            )}
            {!search.day && completionNotice}
          </NoticeStack>
        }
        renderNeighbor={(month) => (
          <NeighborMonth
            group={group}
            month={month}
            today={today}
            member={member}
            view={search.view}
            withPress={completion.withPress}
          />
        )}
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
          aside={dayTotal && <DayTotalLabel total={dayTotal} />}
          notice={
            <NoticeStack>
              {isDayStale && (
                <LoadErrorNotice
                  retrying={dayFailures.some(({ isFetching }) => isFetching)}
                  onRetry={() => retry(dayFailures)}
                />
              )}
              {completionNotice}
            </NoticeStack>
          }
          footer={
            // 端の月の表には、予定に使えない日付も出る。
            isCalendarDate(search.day) && (
              <Link
                {...(showsEvents
                  ? { to: "/events/new", search: { day: search.day } }
                  : {
                      to: "/transactions/new",
                      search: { day: search.day, kind: "expense" },
                    })}
                className={buttonVariants({ className: "text-[15px]" })}
              >
                ＋ この日に追加
              </Link>
            )
          }
        >
          <DayDetails
            date={search.day}
            group={group}
            member={member}
            events={{
              items: events.data?.events,
              failed: hasFailed(events),
              retrying: events.isFetching,
            }}
            todos={{
              items: todos,
              failed: hasFailed(todosQuery),
              retrying: todosQuery.isFetching,
            }}
            entries={{
              items: entries,
              failed: hasFailed(entriesQuery),
              retrying: entriesQuery.isFetching,
            }}
            onTodoChange={completion.setCompleted}
            onRetry={() => retry(dayFailures)}
          />
        </DaySheet>
      )}
    </>
  );
}
