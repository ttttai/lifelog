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

export type DailyReport = {
  date: LocalDate;
  events: ReportList<ReportEvent>;
  todos: ReportList<ReportTodo>;
};

/** 予定も締切のTodoもない日は、送らないのでundefinedを返す。 */
export function dailyReport(input: {
  today: LocalDate;
  members: ReportMember[];
  events: EventSource[];
  todos: TodoSource[];
}): DailyReport | undefined {
  const { today, members } = input;
  const range = { from: today, to: today };
  const events = reportEvents(input.events, range, members);
  const todos = reportTodos(input.todos, range, members);
  if (events.items.length === 0 && todos.items.length === 0) return undefined;
  return { date: today, events, todos };
}
