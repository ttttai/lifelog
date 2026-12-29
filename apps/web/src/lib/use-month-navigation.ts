import {
  addMonths,
  type LocalDate,
  parseYearMonth,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";

/** 今の指定（省略すると当月）から、次の指定を作る。 */
export type ChangeMonth = (
  update: (month: YearMonth | undefined) => YearMonth | undefined,
) => void;

export function useMonthNavigation(
  month: YearMonth,
  today: LocalDate,
  onMonthChange: ChangeMonth,
) {
  const thisMonth = toYearMonth(today);
  // 表示できる範囲の外になるときは、undefined。
  const shifted = (from: YearMonth, count: number) =>
    parseYearMonth(addMonths(from, count));
  // 当月は指定しない。指定すると、月が変わっても前の月のままになる。
  const specify = (next: YearMonth | undefined) =>
    next === thisMonth ? undefined : next;
  // 描き直す前に続けて押しても1回ずつ進むように、そのときの月から数える。
  const move = (count: number) =>
    shifted(month, count) &&
    (() =>
      onMonthChange((current) =>
        specify(shifted(current ?? thisMonth, count) ?? current),
      ));

  return {
    goPrevious: move(-1) || undefined,
    goNext: move(1) || undefined,
    /** 表示できる月だけを渡す。 */
    goTo: (next: YearMonth) => onMonthChange(() => specify(next)),
    goToday: () => onMonthChange(() => undefined),
  };
}
