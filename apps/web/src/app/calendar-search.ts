import {
  isLocalDate,
  type LocalDate,
  monthGrid,
  parseYearMonth,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import type { CalendarView } from "../features/calendar/view-switch";

/** カレンダーの表示を決める、URLの検索パラメータ。 */
export type CalendarSearch = {
  month?: YearMonth;
  member?: string;
  view?: CalendarView;
};

/** カレンダーの画面だけで使う検索パラメータ。 */
export type DaySearch = {
  /** 詳細を開いている日。 */
  day?: LocalDate;
};

// 正しくない値はないものとして扱う。知らないメンバーは画面で全体にする。
export const validateCalendarSearch = (
  search: Record<string, unknown>,
): CalendarSearch => ({
  month:
    typeof search.month === "string" ? parseYearMonth(search.month) : undefined,
  member: typeof search.member === "string" ? search.member : undefined,
  view: search.view === "account-book" ? search.view : undefined,
});

// 表示できる最初と最後の月。その表に出る前後の月の日付も開ける。
const FIRST_MONTH: YearMonth = "2000-01";
const LAST_MONTH: YearMonth = "2099-12";
const FIRST_DAY = monthGrid(FIRST_MONTH)[0] as LocalDate;
const LAST_DAY = monthGrid(LAST_MONTH).at(-1) as LocalDate;

export const validateDaySearch = ({
  day,
}: Record<string, unknown>): DaySearch => ({
  day:
    typeof day === "string" &&
    isLocalDate(day) &&
    day >= FIRST_DAY &&
    day <= LAST_DAY
      ? day
      : undefined,
});

/** 詳細を開いている日が表に出る月。monthの表に出ていれば、monthのまま。 */
export function monthWithDay(month: YearMonth, day?: LocalDate): YearMonth {
  if (!day || monthGrid(month).includes(day)) return month;
  return (
    parseYearMonth(toYearMonth(day)) ??
    (day < FIRST_MONTH ? FIRST_MONTH : LAST_MONTH)
  );
}
