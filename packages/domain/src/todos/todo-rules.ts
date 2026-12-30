import { addDays } from "../calendar/days";
import { isCalendarDate } from "../calendar/local-date";
import type { LocalDate } from "../calendar/month-grid";
import type { EventDraft } from "../events/event-rules";
import { occurrencesBetween } from "../events/occurrences";
import { parseName, parseOptionalText } from "../text/parse-text";

export const TODO_TITLE_MAX_LENGTH = 100;
export const TODO_NOTE_MAX_LENGTH = 2000;

export type TodoDraft = {
  title: string;
  dueDate: LocalDate | null;
  /** nullは全員のTodo。 */
  memberId: string | null;
  /** nullは予定への紐づけなし。 */
  eventId: string | null;
  note: string | null;
};

export type TodoProblem =
  | "empty"
  | "too_long"
  | "invalid_date"
  // メンバーと予定がグループにあるかどうかは、保存するときに確かめる。
  | "not_member"
  | "event_not_found";

export type TodoError = { path: keyof TodoDraft; reason: TodoProblem };

export function checkTodo(
  draft: TodoDraft,
): { ok: true; value: TodoDraft } | { ok: false; errors: TodoError[] } {
  const errors: TodoError[] = [];

  const title = parseName(draft.title, TODO_TITLE_MAX_LENGTH);
  if (!title.ok) errors.push({ path: "title", reason: title.reason });

  if (draft.dueDate !== null && !isCalendarDate(draft.dueDate)) {
    errors.push({ path: "dueDate", reason: "invalid_date" });
  }

  const note = parseOptionalText(draft.note, TODO_NOTE_MAX_LENGTH);
  if (!note.ok) errors.push({ path: "note", reason: note.reason });

  if (!title.ok || !note.ok || errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { ...draft, title: title.value, note: note.value },
  };
}

/** todayは日本時間の今日。今日が締切のものは、まだ期限切れではない。 */
export function isOverdue(
  todo: { dueDate: LocalDate | null; completedAt: string | null },
  today: LocalDate,
): boolean {
  return (
    todo.completedAt === null && todo.dueDate !== null && todo.dueDate < today
  );
}

// うるう日の毎年の予定でも、次の回は必ずこの間にある。
const NEXT_WITHIN_DAYS = 4 * 366;

/**
 * 予定からTodoを追加するときに、最初に入れておく締切日。繰り返しの予定では、
 * 今日か、今日より後に始まる次の回の開始日。もう回がなければ、最初の開始日。
 */
export function dueDateFromEvent(
  event: Pick<
    EventDraft,
    "startDate" | "endDate" | "recurrence" | "recurrenceUntil"
  >,
  today: LocalDate,
): LocalDate {
  if (event.startDate >= today) return event.startDate;
  const next = occurrencesBetween(
    event,
    today,
    addDays(today, NEXT_WITHIN_DAYS),
  ).find(({ startDate }) => startDate >= today);
  // 表示できる範囲の外は、締切日にできない。
  return next && isCalendarDate(next.startDate)
    ? next.startDate
    : event.startDate;
}
