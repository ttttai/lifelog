import { addDays, daysBetween } from "../calendar/days";
import type { LocalDate } from "../calendar/month-grid";
import { type EventDraft, isLocalDate, type Recurrence } from "./event-rules";

export type Occurrence = { startDate: LocalDate; endDate: LocalDate };

const LAST_DATE: LocalDate = "9999-12-31";

const INTERVALS: Record<
  Exclude<Recurrence, "none">,
  { unit: "day" | "month"; step: number }
> = {
  daily: { unit: "day", step: 1 },
  weekly: { unit: "day", step: 7 },
  monthly: { unit: "month", step: 1 },
  yearly: { unit: "month", step: 12 },
};

/** fromからtoまで（両端を含む）に1日でもかかる回を、早い順に返す。 */
export function occurrencesBetween(
  event: Pick<
    EventDraft,
    "startDate" | "endDate" | "recurrence" | "recurrenceUntil"
  >,
  from: LocalDate,
  to: LocalDate,
): Occurrence[] {
  const { startDate, endDate, recurrence, recurrenceUntil } = event;
  if (recurrence === "none") {
    return startDate <= to && endDate >= from ? [{ startDate, endDate }] : [];
  }

  const length = daysBetween(startDate, endDate);
  // 繰り返しの終了日が区切るのは、回の開始日。
  const lastStart =
    recurrenceUntil !== null && recurrenceUntil < to ? recurrenceUntil : to;
  // これより前に始まる回は、fromに届かない。
  const skipDays = Math.max(0, daysBetween(startDate, from) - length);
  const { unit, step } = INTERVALS[recurrence];
  const starts =
    unit === "day"
      ? everyDays(startDate, step, skipDays, lastStart)
      : everyMonths(startDate, step, skipDays, lastStart);

  return starts
    .map((start) => ({
      startDate: start,
      endDate:
        daysBetween(start, LAST_DATE) < length
          ? LAST_DATE
          : addDays(start, length),
    }))
    .filter((occurrence) => occurrence.endDate >= from);
}

function everyDays(
  startDate: LocalDate,
  step: number,
  skipDays: number,
  lastStart: LocalDate,
): LocalDate[] {
  const lastOffset = daysBetween(startDate, lastStart);
  const starts: LocalDate[] = [];
  for (
    let offset = Math.ceil(skipDays / step) * step;
    offset <= lastOffset;
    offset += step
  ) {
    starts.push(addDays(startDate, offset));
  }
  return starts;
}

function everyMonths(
  startDate: LocalDate,
  step: number,
  skipDays: number,
  lastStart: LocalDate,
): LocalDate[] {
  // 月は0年1月からの通し番号で数える。
  const monthNumber = (date: LocalDate) =>
    Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const first = monthNumber(startDate);
  const skipMonths = monthNumber(addDays(startDate, skipDays)) - first;
  const day = startDate.slice(8);

  const starts: LocalDate[] = [];
  for (
    let month = first + Math.floor(skipMonths / step) * step;
    month <= monthNumber(lastStart);
    month += step
  ) {
    const year = String(Math.floor(month / 12)).padStart(4, "0");
    const monthOfYear = String((month % 12) + 1).padStart(2, "0");
    // 前の回からではなく開始日の日で数え、その日がない月や年は飛ばす。
    const start = `${year}-${monthOfYear}-${day}`;
    if (isLocalDate(start) && start <= lastStart) starts.push(start);
  }
  return starts;
}
