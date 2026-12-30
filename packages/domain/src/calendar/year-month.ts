import type { LocalDate, YearMonth } from "./month-grid";

// 画面で表示できる月は2000-01から2099-12まで。
const DISPLAYABLE_YEAR_MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;

export function parseYearMonth(value: string): YearMonth | undefined {
  return DISPLAYABLE_YEAR_MONTH.test(value) ? value : undefined;
}

export function toYearMonth(date: LocalDate): YearMonth {
  return date.slice(0, 7);
}

export function addMonths(month: YearMonth, count: number): YearMonth {
  const total =
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + count;
  const year = String(Math.floor(total / 12)).padStart(4, "0");
  const monthNumber = String((total % 12) + 1).padStart(2, "0");
  return `${year}-${monthNumber}`;
}

/** 0が日曜。 */
export function dayOfWeek(date: LocalDate): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  return new Date(date).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}
