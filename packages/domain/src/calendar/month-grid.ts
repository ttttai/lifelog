/** `YYYY-MM` */
export type YearMonth = string;

/** `YYYY-MM-DD` */
export type LocalDate = string;

const YEAR_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const GRID_DAYS = 6 * 7;

// Date.UTC reads years 0-99 as 1900-1999. The Gregorian calendar repeats every
// 400 years, so compute in a shifted year and shift back when formatting.
const YEAR_SHIFT = 400;

/** The 42 days (6 weeks, Sunday first) shown for a month. */
export function monthGrid(month: YearMonth): LocalDate[] {
  const match = YEAR_MONTH.exec(month);
  if (!match) {
    throw new RangeError(`Invalid month (expected YYYY-MM): ${month}`);
  }
  const year = Number(match[1]) + YEAR_SHIFT;
  const monthIndex = Number(match[2]) - 1;
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();

  return Array.from({ length: GRID_DAYS }, (_, index) =>
    toLocalDate(Date.UTC(year, monthIndex, 1 - firstWeekday + index)),
  );
}

function toLocalDate(shiftedTime: number): LocalDate {
  const date = new Date(shiftedTime);
  const year = String(date.getUTCFullYear() - YEAR_SHIFT).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
