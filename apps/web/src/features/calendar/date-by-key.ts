import {
  addDays,
  addMonths,
  dateInMonth,
  dayOfWeek,
  FIRST_DATE,
  LAST_DATE,
  type LocalDate,
  toYearMonth,
} from "@lifelog/contract";

const sameDay = (date: LocalDate, months: number) =>
  dateInMonth(addMonths(toYearMonth(date), months), Number(date.slice(8)));

const moves: Record<string, (date: LocalDate) => LocalDate> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  Home: (date) => addDays(date, -dayOfWeek(date)),
  End: (date) => addDays(date, 6 - dayOfWeek(date)),
  PageUp: (date) => sameDay(date, -1),
  PageDown: (date) => sameDay(date, 1),
};

/** キーで移る先の日。表示できる範囲の端で止まる。日付を移らないキーでは、undefined。 */
export function dateByKey(key: string, from: LocalDate): LocalDate | undefined {
  const date = moves[key]?.(from);
  if (!date) return undefined;
  if (date < FIRST_DATE) return FIRST_DATE;
  if (date > LAST_DATE) return LAST_DATE;
  return date;
}
