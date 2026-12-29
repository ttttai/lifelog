import { daysBetween } from "../calendar/days";
import type { LocalDate } from "../calendar/month-grid";
import { FIRST_DATE, LAST_DATE } from "../calendar/year-month";
import { parseName } from "../groups/parse-name";

export const EVENT_TITLE_MAX_LENGTH = 100;
export const EVENT_LOCATION_MAX_LENGTH = 200;
export const EVENT_NOTE_MAX_LENGTH = 2000;
export const EVENT_MAX_DAYS = 366;
export const EVENT_RANGE_MAX_DAYS = 100;

export const RECURRENCES = [
  "none",
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;

export type Recurrence = (typeof RECURRENCES)[number];

export type EventDraft = {
  title: string;
  /** nullは全員の予定。 */
  memberId: string | null;
  startDate: LocalDate;
  endDate: LocalDate;
  /** `HH:MM`。両方nullなら終日。 */
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  note: string | null;
  recurrence: Recurrence;
  /** この日を含む。 */
  recurrenceUntil: LocalDate | null;
};

export type EventProblem =
  | "empty"
  | "too_long"
  | "invalid_date"
  | "invalid_time"
  | "missing"
  | "before_start"
  | "not_after_start"
  | "period_too_long"
  // グループのメンバーかどうかは、保存するときに確かめる。
  | "not_member";

export type EventError = { path: keyof EventDraft; reason: EventProblem };

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isLocalDate(value: string): boolean {
  if (!LOCAL_DATE.test(value)) return false;
  const time = new Date(value);
  // 2月30日のような日付は翌月にずれるので、文字列に戻して比べる。
  return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(value);
}

/** 予定に使える日付かどうか。カレンダーに出せない日付は、見つけられなくなるので使えない。 */
export function isEventDate(value: string): boolean {
  return isLocalDate(value) && value >= FIRST_DATE && value <= LAST_DATE;
}

// 両端の日を含めて数える。
const countDays = (from: LocalDate, to: LocalDate) => daysBetween(from, to) + 1;

/** 予定の一覧を読める期間かどうか。fromとtoは存在する日付。 */
export function isEventRange(from: LocalDate, to: LocalDate): boolean {
  return from <= to && countDays(from, to) <= EVENT_RANGE_MAX_DAYS;
}

export function checkEvent(
  draft: EventDraft,
): { ok: true; value: EventDraft } | { ok: false; errors: EventError[] } {
  const errors: EventError[] = [];
  const add = (path: keyof EventDraft, reason: EventProblem) =>
    errors.push({ path, reason });

  const title = parseName(draft.title, EVENT_TITLE_MAX_LENGTH);
  if (!title.ok) add("title", title.reason);

  const optional = (path: "location" | "note", maxLength: number) => {
    const parsed = parseName(draft[path] ?? "", maxLength);
    if (parsed.ok) return parsed.value;
    if (parsed.reason === "too_long") add(path, "too_long");
    return null;
  };
  const location = optional("location", EVENT_LOCATION_MAX_LENGTH);
  const note = optional("note", EVENT_NOTE_MAX_LENGTH);

  const { startDate, endDate, startTime, endTime, recurrence } = draft;
  const startOk = isEventDate(startDate);
  if (!startOk) add("startDate", "invalid_date");
  if (!isEventDate(endDate)) add("endDate", "invalid_date");
  else if (startOk && endDate < startDate) add("endDate", "before_start");
  else if (startOk && countDays(startDate, endDate) > EVENT_MAX_DAYS) {
    add("endDate", "period_too_long");
  }

  if (startTime !== null && !TIME.test(startTime)) {
    add("startTime", "invalid_time");
  }
  if (endTime !== null && !TIME.test(endTime)) add("endTime", "invalid_time");
  if (startTime === null && endTime !== null) add("startTime", "missing");
  if (startTime !== null && endTime === null) add("endTime", "missing");
  if (
    startTime !== null &&
    endTime !== null &&
    TIME.test(startTime) &&
    TIME.test(endTime) &&
    startDate === endDate &&
    endTime <= startTime
  ) {
    add("endTime", "not_after_start");
  }

  const recurrenceUntil = recurrence === "none" ? null : draft.recurrenceUntil;
  if (recurrenceUntil !== null) {
    if (!isEventDate(recurrenceUntil)) {
      add("recurrenceUntil", "invalid_date");
    } else if (startOk && recurrenceUntil < startDate) {
      add("recurrenceUntil", "before_start");
    }
  }

  if (!title.ok || errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ...draft,
      title: title.value,
      location,
      note,
      recurrenceUntil,
    },
  };
}
