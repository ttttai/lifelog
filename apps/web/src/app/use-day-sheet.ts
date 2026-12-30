import { type LocalDate, toYearMonth, type YearMonth } from "@lifelog/contract";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { validateDaySearch } from "./calendar-search";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** カレンダーの日付を押して積んだ履歴。1つ前は、閉じたカレンダーになる。 */
    openedFromCalendar?: true;
  }
}

/** 1日の詳細を開け閉めする。開いている日は、URLのdayで決まる。 */
export function useDaySheet(month: YearMonth, today: LocalDate) {
  const navigate = useNavigate({ from: "/" });
  const router = useRouter();
  // 画面を描き直す前に続けて操作されることがあるので、今のURLを確かめる。
  const isOpen = () =>
    validateDaySearch(
      router.options.parseSearch(router.history.location.search),
    ).day !== undefined;

  return {
    open(day: LocalDate) {
      if (isOpen()) return;
      navigate({
        search: (current) => ({ ...current, day }),
        state: { openedFromCalendar: true },
      });
    },
    close() {
      if (!isOpen()) return;
      // ブラウザの「戻る」と重なると、popstateが届くまでは、もう戻り始めているかを
      // 知る方法がない。その間に閉じる操作が続くと、2つ戻ることがある。
      if (router.history.location.state.openedFromCalendar) {
        router.history.back();
        return;
      }
      // dayだけで決まっていた月も、閉じた後に変わらないようにする。
      navigate({
        search: (current) => ({
          ...current,
          day: undefined,
          month: month === toYearMonth(today) ? undefined : month,
        }),
        replace: true,
      });
    },
  };
}
