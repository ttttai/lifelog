import type { AccountBookEntry } from "../account-book/fixed-costs";
import { totalsOf } from "../account-book/totals";
import { addDays } from "../calendar/days";
import type { LocalDate } from "../calendar/month-grid";
import { dayOfWeek } from "../calendar/year-month";
import {
  type EventSource,
  type ReportEvent,
  type ReportList,
  type ReportMember,
  type ReportTodo,
  reportEvents,
  reportTodos,
  type TodoSource,
} from "./report-items";

const TOP_CATEGORIES = 3;

export type WeeklyReport = {
  expense: number;
  /** 今週から先週を引いた額。減ったら負になる。 */
  difference: number;
  /** 金額の多い順。 */
  categories: { name: string; amount: number }[];
  /** 上のカテゴリに入らない分。なければ0。 */
  otherAmount: number;
  /** 負担額。 */
  members: { displayName: string; expense: number }[];
  events: ReportList<ReportEvent>;
  todos: ReportList<ReportTodo>;
};

/** 月曜から日曜までを1週間とし、todayを含む週と、その前後の週を返す。 */
export function reportWeeks(today: LocalDate) {
  // dayOfWeekは日曜が0。
  const monday = addDays(today, -((dayOfWeek(today) + 6) % 7));
  const week = (offset: number) => ({
    from: addDays(monday, offset * 7),
    to: addDays(monday, offset * 7 + 6),
  });
  return { last: week(-1), current: week(0), next: week(1) };
}

export function weeklyReport(input: {
  today: LocalDate;
  /** 先週と今週の記録を含むこと。 */
  entries: AccountBookEntry[];
  members: ReportMember[];
  events: EventSource[];
  todos: TodoSource[];
}): WeeklyReport {
  const { today, entries, members, events, todos } = input;
  const weeks = reportWeeks(today);
  const expensesIn = ({ from, to }: { from: LocalDate; to: LocalDate }) =>
    entries.filter(
      ({ kind, date }) => kind === "expense" && date >= from && date <= to,
    );
  const current = expensesIn(weeks.current);
  const { expense } = totalsOf(current);

  const categories = [
    ...Map.groupBy(current, ({ category }) => category.id).values(),
  ]
    .map((group) => ({
      name: group[0]?.category.name ?? "",
      amount: totalsOf(group).expense,
    }))
    .toSorted((a, b) => b.amount - a.amount)
    .slice(0, TOP_CATEGORIES);

  return {
    expense,
    difference: expense - totalsOf(expensesIn(weeks.last)).expense,
    categories,
    otherAmount:
      expense - categories.reduce((sum, { amount }) => sum + amount, 0),
    members: members.map(({ id, displayName }) => ({
      displayName,
      expense: totalsOf(current, id).expense,
    })),
    events: reportEvents(events, weeks.next, members),
    todos: reportTodos(todos, weeks.next, members),
  };
}
