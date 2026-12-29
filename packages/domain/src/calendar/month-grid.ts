/** `YYYY-MM` */
export type YearMonth = string;

/** `YYYY-MM-DD` */
export type LocalDate = string;

export const YEAR_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const GRID_DAYS = 6 * 7;

// Date.UTCは0〜99年を1900〜1999年と読む。グレゴリオ暦は400年で繰り返すので、
// 年をずらして計算し、文字列にするときに戻す。
const YEAR_SHIFT = 400;

/** 1か月の表示に使う42日（日曜始まりの6週）。 */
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
