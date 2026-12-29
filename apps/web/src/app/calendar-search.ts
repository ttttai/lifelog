import {
  FIRST_DATE,
  isLocalDate,
  LAST_DATE,
  type LocalDate,
  monthGrid,
  parseYearMonth,
  type TransactionKind,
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

/** カレンダーと、追加の画面だけで使う検索パラメータ。 */
export type DaySearch = {
  /** 詳細を開いている日。追加の画面では、最初に入れておく日。 */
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
const FIRST_MONTH = toYearMonth(FIRST_DATE);
const LAST_MONTH = toYearMonth(LAST_DATE);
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

/** 追加の画面だけで使う検索パラメータ。 */
export type AddSearch = DaySearch & {
  /** Todoに最初に紐づけておく予定。予定の追加に切り替えても、戻ったときのために残す。 */
  event?: string;
};

export const validateAddSearch = (
  search: Record<string, unknown>,
): AddSearch => ({
  ...validateDaySearch(search),
  event: typeof search.event === "string" ? search.event : undefined,
});

/** 支出と収入の追加の画面だけで使う検索パラメータ。 */
export const validateAddTransactionSearch = (
  search: Record<string, unknown>,
): AddSearch & { kind: TransactionKind } => ({
  ...validateAddSearch(search),
  kind: search.kind === "income" ? "income" : "expense",
});

/** カレンダーと家計簿で表示する月。指定がなければ当月。 */
export const shownMonth = (
  { month }: CalendarSearch,
  today: LocalDate,
): YearMonth => month ?? toYearMonth(today);

// 表示できる範囲の外の日付では、端の月。
const displayableMonth = (date: LocalDate): YearMonth =>
  parseYearMonth(toYearMonth(date)) ??
  (date < FIRST_MONTH ? FIRST_MONTH : LAST_MONTH);

/** 詳細を開いている日が表に出る月。monthの表に出ていれば、monthのまま。 */
export const monthWithDay = (month: YearMonth, day?: LocalDate): YearMonth =>
  !day || monthGrid(month).includes(day) ? month : displayableMonth(day);

/** 表示中の月に追加するときに、最初に入れておく日。当月は、省略して今日にする。 */
export const dayToAdd = (
  month: YearMonth | undefined,
  today: LocalDate,
): LocalDate | undefined =>
  month === undefined || month === toYearMonth(today)
    ? undefined
    : `${month}-01`;

/** その日付の月を出す、URLの指定。当月は指定しない。 */
export function calendarMonth(date: LocalDate, today: LocalDate) {
  const month = displayableMonth(date);
  return month === toYearMonth(today) ? undefined : month;
}
