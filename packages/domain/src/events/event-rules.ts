import { countDays, isCalendarDate } from "../calendar/local-date";
import type { LocalDate } from "../calendar/month-grid";
import { parseName, parseOptionalText } from "../text/parse-text";

export const EVENT_TITLE_MAX_LENGTH = 100;
export const EVENT_LOCATION_MAX_LENGTH = 200;
export const EVENT_NOTE_MAX_LENGTH = 2000;
export const EVENT_MAX_DAYS = 366;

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
  /** nullはカテゴリなし。 */
  categoryId: string | null;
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
  | "not_member"
  // グループの予定のカテゴリで、非表示でないかも、保存するときに確かめる。
  | "category_unavailable";

export type EventError = { path: keyof EventDraft; reason: EventProblem };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function checkEvent(
  draft: EventDraft,
): { ok: true; value: EventDraft } | { ok: false; errors: EventError[] } {
  const errors: EventError[] = [];
  const add = (path: keyof EventDraft, reason: EventProblem) =>
    errors.push({ path, reason });

  const title = parseName(draft.title, EVENT_TITLE_MAX_LENGTH);
  if (!title.ok) add("title", title.reason);

  const location = parseOptionalText(draft.location, EVENT_LOCATION_MAX_LENGTH);
  if (!location.ok) add("location", location.reason);
  const note = parseOptionalText(draft.note, EVENT_NOTE_MAX_LENGTH);
  if (!note.ok) add("note", note.reason);

  const { startDate, endDate, startTime, endTime, recurrence } = draft;
  const startOk = isCalendarDate(startDate);
  if (!startOk) add("startDate", "invalid_date");
  if (!isCalendarDate(endDate)) add("endDate", "invalid_date");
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
    if (!isCalendarDate(recurrenceUntil)) {
      add("recurrenceUntil", "invalid_date");
    } else if (startOk && recurrenceUntil < startDate) {
      add("recurrenceUntil", "before_start");
    }
  }

  if (!title.ok || !location.ok || !note.ok || errors.length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      ...draft,
      title: title.value,
      location: location.value,
      note: note.value,
      recurrenceUntil,
    },
  };
}
