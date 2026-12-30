import { type Group, isCalendarDate, toYearMonth } from "@lifelog/contract";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { LoadErrorNotice } from "../components/load-error";
import { buttonVariants } from "../components/ui/button";
import { CalendarScreen } from "../features/calendar/calendar-screen";
import { DaySheet } from "../features/calendar/day-sheet";
import { countInMonth, eventItems } from "../features/events/event-items";
import { useMonthEvents } from "../features/events/use-events";
import { CompletionFailureNotice } from "../features/todos/completion-notice";
import { countOpenInMonth, todoItems } from "../features/todos/todo-items";
import { useTodoCompletion } from "../features/todos/use-todo-completion";
import { useMonthTodos } from "../features/todos/use-todos";
import { focusHeading } from "../lib/focus-heading";
import { hasFailed } from "../lib/query-client";
import { useToday } from "../lib/use-today";
import { type CalendarSearch, monthWithDay } from "./calendar-search";
import { DayDetails } from "./day-details";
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
  const todosQuery = useMonthTodos(group.id, month);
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
    events.data &&
    eventItems(events.data.events, { month, members: group.members, member });
  const showsEvents = search.view !== "account-book";
  const failures = [events, todosQuery].filter(hasFailed);
  const retrying = failures.some(({ isFetching }) => isFetching);
  const retry = () => {
    for (const { refetch } of failures) refetch();
  };
  // 戻るボタンで切り替えをたどらないように、履歴は置き換える。
  const change = (changed: (current: CalendarSearch) => CalendarSearch) =>
    navigate({
      to: "/",
      search: (current) => ({ ...current, ...changed(current) }),
      replace: true,
    });

  // 金額は、6段階目で集計して渡す。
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
        notice={
          <div className="absolute inset-x-3 bottom-3 mx-auto flex max-w-[380px] flex-col gap-2">
            {showsEvents && failures.length > 0 && (
              <LoadErrorNotice
                retrying={retrying}
                onRetry={retry}
                className="static w-full"
              />
            )}
            {!search.day && completionNotice}
          </div>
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
          notice={completionNotice}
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
            onTodoChange={completion.setCompleted}
            onRetry={retry}
          />
        </DaySheet>
      )}
    </>
  );
}
