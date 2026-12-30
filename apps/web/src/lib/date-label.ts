import {
  addMonths,
  dayOfWeek,
  type LocalDate,
  type YearMonth,
} from "@lifelog/contract";

export const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

export const weekdayName = (date: LocalDate) => WEEKDAYS[dayOfWeek(date)];

export const monthLabel = (month: YearMonth) =>
  `${month.slice(0, 4)}年${Number(month.slice(5))}月`;

/** baseと違う年の月には、年も付ける。 */
export const shortMonthLabel = (month: YearMonth, base: YearMonth) =>
  month.slice(0, 4) === base.slice(0, 4)
    ? `${Number(month.slice(5))}月`
    : monthLabel(month);

/** 月末。baseから1年以内にさかのぼる月は、月だけでわかるので年を付けない。 */
export const monthEndLabel = (month: YearMonth, base: YearMonth) =>
  month <= base && month > addMonths(base, -12)
    ? `${Number(month.slice(5))}月末`
    : `${monthLabel(month)}末`;

export const monthDayLabel = (date: LocalDate) =>
  `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;

/** いつも年を付ける。 */
export const fullDateLabel = (date: LocalDate) =>
  `${Number(date.slice(0, 4))}年${monthDayLabel(date)}`;

/** todayと違う年の日付には、年も付ける。 */
export const dateLabel = (date: LocalDate, today: LocalDate) =>
  date.slice(0, 4) === today.slice(0, 4)
    ? monthDayLabel(date)
    : fullDateLabel(date);
