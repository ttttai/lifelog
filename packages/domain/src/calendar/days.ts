import type { LocalDate } from "./month-grid";

const DAY_MS = 24 * 60 * 60 * 1000;

/** 結果は9999-12-31までであること。 */
export function addDays(date: LocalDate, days: number): LocalDate {
  const time = new Date(date);
  time.setUTCDate(time.getUTCDate() + days);
  return time.toISOString().slice(0, 10);
}

/** aからbまでの日数。同じ日なら0で、bが前なら負になる。 */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return (Date.parse(b) - Date.parse(a)) / DAY_MS;
}

export const earlierDate = (a: LocalDate, b: LocalDate): LocalDate =>
  a < b ? a : b;
export const laterDate = (a: LocalDate, b: LocalDate): LocalDate =>
  a > b ? a : b;
