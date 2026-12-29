import {
  addDays,
  daysBetween,
  type Event,
  type EventDraft,
  eventDraftSchema,
  isCalendarDate,
  LAST_DATE,
  type LocalDate,
  type Recurrence,
} from "@lifelog/contract";
import type { AddDraft } from "../../lib/add-draft";
import type { CategoryChoice } from "../../lib/category-choice";
import { type ParsedDraft, parseDraft } from "../../lib/parse-draft";

/** 入力欄の値。空の日付や時刻は空文字になる。 */
export type EventFormValues = {
  title: string;
  memberId: string | null;
  category: CategoryChoice | null;
  // 切り替えて戻しても時刻が残るように、時刻とは別に持つ。
  allDay: boolean;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  location: string;
  note: string;
  recurrence: Recurrence;
  recurrenceUntil: string;
  /** 終了日との間隔を数える開始日。空なら、開始日を変えても終了日は動かさない。 */
  anchorDate: string;
  /** 開始時刻から終了時刻までの分。0なら、開始時刻を変えても終了時刻は動かさない。
      終了時刻を23:59で止めても、元の間隔を覚えておく。 */
  duration: number;
};

const LAST_MINUTE = 23 * 60 + 59;

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const toTime = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");

const durationOf = (startTime: string, endTime: string) =>
  startTime && endTime > startTime
    ? toMinutes(endTime) - toMinutes(startTime)
    : 0;
// その日のうちに収める。
const endOf = (startTime: string, duration: number) =>
  toTime(Math.min(toMinutes(startTime) + duration, LAST_MINUTE));

// 次の正時から1時間。
function defaultTimes(hour: number) {
  const startTime = toTime(Math.min(hour + 1, 23) * 60);
  const duration = 60;
  return { startTime, endTime: endOf(startTime, duration), duration };
}

/** draftは引き継ぐ入力、hourは、開いたときの日本の時刻の「時」。 */
export function newValues({
  day,
  draft,
  hour,
}: {
  day: LocalDate;
  draft: AddDraft;
  hour: number;
}): EventFormValues {
  return {
    title: draft.title,
    memberId: draft.memberId,
    category: draft.category ?? null,
    allDay: hour === 23,
    startDate: day,
    endDate: day,
    anchorDate: day,
    ...defaultTimes(hour),
    location: "",
    note: "",
    recurrence: "none",
    recurrenceUntil: "",
  };
}

export function editValues(event: Event, hour: number): EventFormValues {
  const { startTime, endTime } = event;
  return {
    ...defaultTimes(hour),
    ...(startTime &&
      endTime && {
        startTime,
        endTime,
        duration: durationOf(startTime, endTime),
      }),
    allDay: startTime === null,
    title: event.title,
    memberId: event.memberId,
    category:
      event.categoryId && event.category
        ? { id: event.categoryId, ...event.category }
        : null,
    startDate: event.startDate,
    endDate: event.endDate,
    anchorDate: event.startDate,
    location: event.location ?? "",
    note: event.note ?? "",
    recurrence: event.recurrence,
    recurrenceUntil: event.recurrenceUntil ?? "",
  };
}

export function changeStartDate(
  values: EventFormValues,
  startDate: string,
): EventFormValues {
  // 年を打っている途中は「0002-01-24」のような値になる。
  if (!isCalendarDate(startDate)) return { ...values, startDate };
  const { anchorDate, endDate } = values;
  if (!anchorDate || !isCalendarDate(endDate) || endDate < anchorDate) {
    return { ...values, startDate, anchorDate: startDate };
  }
  const moved = addDays(startDate, daysBetween(anchorDate, endDate));
  // 動かせないときは間隔を覚えたままにし、理由は保存のときに伝える。
  if (moved > LAST_DATE) return { ...values, startDate };
  return { ...values, startDate, endDate: moved, anchorDate: startDate };
}

export const changeEndDate = (
  values: EventFormValues,
  endDate: string,
): EventFormValues => ({
  ...values,
  endDate,
  anchorDate: isCalendarDate(values.startDate) ? values.startDate : "",
});

export function changeStartTime(
  values: EventFormValues,
  startTime: string,
): EventFormValues {
  if (!startTime) return { ...values, startTime };
  const { startDate, endDate, endTime, duration } = values;
  if (startDate !== endDate || !duration) {
    return { ...values, startTime, duration: durationOf(startTime, endTime) };
  }
  return { ...values, startTime, endTime: endOf(startTime, duration) };
}

export const changeEndTime = (
  values: EventFormValues,
  endTime: string,
): EventFormValues => ({
  ...values,
  endTime,
  duration: durationOf(values.startTime, endTime),
});

/** APIと同じ規則で確かめる。 */
export function checkValues({
  allDay,
  anchorDate: _anchorDate,
  duration: _duration,
  category,
  ...values
}: EventFormValues): ParsedDraft<EventDraft> {
  return parseDraft(eventDraftSchema, {
    ...values,
    categoryId: category?.id ?? null,
    startTime: allDay ? null : values.startTime,
    endTime: allDay ? null : values.endTime,
    recurrenceUntil:
      values.recurrence === "none" ? null : values.recurrenceUntil || null,
  });
}
