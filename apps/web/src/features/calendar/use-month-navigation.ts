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
  month: YearMonth | undefined,
  today: LocalDate,
  onMonthChange: ChangeMonth,
) {
  const thisMonth = toYearMonth(today);
  const shownMonth = month ?? thisMonth;
  // 表示できる範囲の外になるときは、undefined。
  const shifted = (from: YearMonth, count: number) =>
    parseYearMonth(addMonths(from, count));
  // 描き直す前に続けて押しても1回ずつ進むように、そのときの月から数える。
  // 当月は指定しない。指定すると、月が変わっても前の月のままになる。
  const move = (count: number) =>
    shifted(shownMonth, count) &&
    (() =>
      onMonthChange((current) => {
        const next = shifted(current ?? thisMonth, count) ?? current;
        return next === thisMonth ? undefined : next;
      }));

  return {
    month: shownMonth,
    goPrevious: move(-1) || undefined,
    goNext: move(1) || undefined,
    goToday: () => onMonthChange(() => undefined),
  };
}
