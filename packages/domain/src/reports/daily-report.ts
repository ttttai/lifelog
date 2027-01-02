import { addDays } from "../calendar/days";
import type { LocalDate } from "../calendar/month-grid";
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

// 当日に初めて知っても間に合わないことがあるので、前もって知らせる。
const DUE_SOON_DAYS = 3;

export type DailyReport = {
  date: LocalDate;
  events: ReportList<ReportEvent>;
  todos: ReportList<ReportTodo>;
};

/** 予定は今日、Todoは締切が3日後までのものを載せる。 */
export const dailyReportRanges = (today: LocalDate) => ({
  events: { from: today, to: today },
  todos: { from: today, to: addDays(today, DUE_SOON_DAYS) },
});

/** 予定も、締切が近いTodoもない日は、送らないのでundefinedを返す。 */
export function dailyReport(input: {
  today: LocalDate;
  members: ReportMember[];
  events: EventSource[];
  todos: TodoSource[];
}): DailyReport | undefined {
  const { today, members } = input;
  const ranges = dailyReportRanges(today);
  const events = reportEvents(input.events, ranges.events, members);
  const todos = reportTodos(input.todos, ranges.todos, members);
  if (events.items.length === 0 && todos.items.length === 0) return undefined;
  return { date: today, events, todos };
}
