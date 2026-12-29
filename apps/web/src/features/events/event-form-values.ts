import {
  addDays,
  daysBetween,
  type Event,
  type EventDraft,
  eventDraftSchema,
  eventProblemMessage,
  isLocalDate,
  type LocalDate,
  type Recurrence,
} from "@lifelog/contract";

// カレンダーで表示できる範囲。
export const MIN_DATE: LocalDate = "2000-01-01";
export const MAX_DATE: LocalDate = "2099-12-31";

/** 入力欄の値。空の日付や時刻は空文字になる。 */
export type EventFormValues = {
  title: string;
  memberId: string | null;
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
  /** 終了との間隔を数える、開始の日付と時刻。空なら、開始を変えても終了は動かさない。 */
  anchorDate: string;
  anchorTime: string;
};

export type EventFormErrors = Partial<Record<keyof EventDraft, string>>;

const LAST_MINUTE = 23 * 60 + 59;

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const toTime = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");

// 年を打っている途中は「0002-01-24」のような値になる。
const isUsableDate = (date: string) =>
  isLocalDate(date) && date >= MIN_DATE && date <= MAX_DATE;

// 次の正時から1時間。その日のうちに収める。
function defaultTimes(hour: number) {
  const start = Math.min(hour + 1, 23) * 60;
  const startTime = toTime(start);
  return {
    startTime,
    endTime: toTime(Math.min(start + 60, LAST_MINUTE)),
    anchorTime: startTime,
  };
}

/** hourは、開いたときの端末の時刻の「時」。 */
export function newValues({
  day,
  memberId,
  hour,
}: {
  day: LocalDate;
  memberId: string | null;
  hour: number;
}): EventFormValues {
  return {
    title: "",
    memberId,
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
    ...(startTime && endTime && { startTime, endTime, anchorTime: startTime }),
    allDay: startTime === null,
    title: event.title,
    memberId: event.memberId,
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
  if (!isUsableDate(startDate)) return { ...values, startDate };
  const { anchorDate, endDate } = values;
  if (!anchorDate || !isUsableDate(endDate) || endDate < anchorDate) {
    return { ...values, startDate, anchorDate: startDate };
  }
  const moved = addDays(startDate, daysBetween(anchorDate, endDate));
  // 動かせないときは間隔を覚えたままにし、理由は保存のときに伝える。
  if (moved > MAX_DATE) return { ...values, startDate };
  return { ...values, startDate, endDate: moved, anchorDate: startDate };
}

export const changeEndDate = (
  values: EventFormValues,
  endDate: string,
): EventFormValues => ({
  ...values,
  endDate,
  anchorDate: isUsableDate(values.startDate) ? values.startDate : "",
});

export function changeStartTime(
  values: EventFormValues,
  startTime: string,
): EventFormValues {
  if (!startTime) return { ...values, startTime };
  const { anchorTime, endTime, startDate, endDate } = values;
  if (
    startDate !== endDate ||
    !anchorTime ||
    !endTime ||
    endTime <= anchorTime
  ) {
    return { ...values, startTime, anchorTime: startTime };
  }
  const moved =
    toMinutes(startTime) + toMinutes(endTime) - toMinutes(anchorTime);
  if (moved > LAST_MINUTE) return { ...values, startTime };
  return {
    ...values,
    startTime,
    endTime: toTime(moved),
    anchorTime: startTime,
  };
}

export const changeEndTime = (
  values: EventFormValues,
  endTime: string,
): EventFormValues => ({ ...values, endTime, anchorTime: values.startTime });

/** APIと同じ規則で確かめる。 */
export function checkValues({
  allDay,
  anchorDate: _anchorDate,
  anchorTime: _anchorTime,
  ...values
}: EventFormValues):
  | { draft: EventDraft; errors?: undefined }
  | { errors: EventFormErrors } {
  const parsed = eventDraftSchema.safeParse({
    ...values,
    startTime: allDay ? null : values.startTime,
    endTime: allDay ? null : values.endTime,
    recurrenceUntil:
      values.recurrence === "none" ? null : values.recurrenceUntil || null,
  });
  const errors: EventFormErrors = {};
  for (const { path, message } of parsed.error?.issues ?? []) {
    errors[path[0] as keyof EventDraft] ??= message;
  }
  // 年の打ち間違いのまま保存すると、カレンダーに出せず、見つけられなくなる。
  for (const path of ["startDate", "endDate", "recurrenceUntil"] as const) {
    const date =
      path === "recurrenceUntil" ? parsed.data?.[path] : values[path];
    if (date && !isUsableDate(date)) {
      errors[path] ??= eventProblemMessage(path, "invalid_date");
    }
  }
  return parsed.success && Object.keys(errors).length === 0
    ? { draft: parsed.data }
    : { errors };
}
