import type { Group, LocalDate, Todo, YearMonth } from "@lifelog/contract";
import { dayTotals } from "../features/account-book/day-totals";
import { useNeighborMonthEntries } from "../features/account-book/use-account-book";
import { MonthCalendar } from "../features/calendar/month-calendar";
import type { CalendarView } from "../features/calendar/view-switch";
import { eventItems } from "../features/events/event-items";
import { useNeighborMonthEvents } from "../features/events/use-events";
import { todoItems } from "../features/todos/todo-items";
import { useNeighborMonthTodos } from "../features/todos/use-todos";

type Props = {
  group: Group;
  month: YearMonth;
  today: LocalDate;
  member?: string;
  /** 保存が終わる前の、完了の操作を重ねる。 */
  withPress: (todo: Todo) => Todo;
};

/** カレンダーを横に動かしている間に見える、前後の月の表。 */
export const NeighborMonth = ({
  view,
  ...props
}: Props & { view?: CalendarView }) =>
  view === "account-book" ? (
    <NeighborEntries {...props} />
  ) : (
    <NeighborEvents {...props} />
  );

function NeighborEvents({ group, month, today, member, withPress }: Props) {
  const events = useNeighborMonthEvents(group.id, month).data?.events ?? [];
  const todos = useNeighborMonthTodos(group.id, month).data?.todos ?? [];
  return (
    <MonthCalendar
      month={month}
      today={today}
      items={[
        ...eventItems(events, { month, member }),
        ...todoItems(todos.map(withPress), member),
      ]}
    />
  );
}

function NeighborEntries({ group, month, today, member }: Props) {
  const entries = useNeighborMonthEntries(group.id, month).data?.entries;
  return (
    <MonthCalendar
      month={month}
      today={today}
      items={[]}
      dayTotals={entries && dayTotals(entries, member)}
    />
  );
}
