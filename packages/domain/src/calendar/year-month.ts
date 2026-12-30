import { type LocalDate, YEAR_MONTH, type YearMonth } from "./month-grid";

/** カレンダーで表示できる最初と最後の日。予定とTodoも、この範囲の日付だけにする。 */
export const FIRST_DATE: LocalDate = "2000-01-01";
export const LAST_DATE: LocalDate = "2099-12-31";

/** 表示できる月だけを返す。 */
export function parseYearMonth(value: string): YearMonth | undefined {
  return YEAR_MONTH.test(value) &&
    value >= toYearMonth(FIRST_DATE) &&
    value <= toYearMonth(LAST_DATE)
    ? value
    : undefined;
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
