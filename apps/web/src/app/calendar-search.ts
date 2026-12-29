import { parseYearMonth, type YearMonth } from "@lifelog/contract";
import type { CalendarView } from "../features/calendar/view-switch";

/** カレンダーの表示を決める、URLの検索パラメータ。 */
export type CalendarSearch = {
  month?: YearMonth;
  member?: string;
  view?: CalendarView;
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
