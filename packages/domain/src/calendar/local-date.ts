import { daysBetween } from "./days";
import type { LocalDate } from "./month-grid";
import { FIRST_DATE, LAST_DATE } from "./year-month";

export const CALENDAR_RANGE_MAX_DAYS = 100;

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isLocalDate(value: string): boolean {
  if (!LOCAL_DATE.test(value)) return false;
  const time = new Date(value);
  // 2月30日のような日付は翌月にずれるので、文字列に戻して比べる。
  return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(value);
}

/** 予定やTodoに使える日付かどうか。カレンダーに出せない日付は、見つけられなくなるので使えない。 */
export function isCalendarDate(value: string): boolean {
  return isLocalDate(value) && value >= FIRST_DATE && value <= LAST_DATE;
}

/** 両端の日を含めて数える。 */
export function countDays(from: LocalDate, to: LocalDate): number {
  return daysBetween(from, to) + 1;
}

/** カレンダーに出すものを、一度に読める期間かどうか。fromとtoは存在する日付。 */
export function isCalendarRange(from: LocalDate, to: LocalDate): boolean {
  return from <= to && countDays(from, to) <= CALENDAR_RANGE_MAX_DAYS;
}
