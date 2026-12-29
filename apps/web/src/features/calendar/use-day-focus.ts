import {
  type LocalDate,
  monthGrid,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { type KeyboardEvent, useState } from "react";
import { dateByKey } from "./date-by-key";

// Tabで止まるマスが変わるときに、フォーカスも新しいマスへ移す。マスが表から消えるときも、
// 消える前に確かめて、同じ描き直しの中で移すので、フォーカスはなくならない。
function createStopRef() {
  let hadFocus = false;
  return (button: HTMLButtonElement) => {
    if (hadFocus) button.focus({ preventScroll: true });
    return () => {
      hadFocus = button === document.activeElement;
    };
  };
}

type Props = {
  month: YearMonth;
  today: LocalDate;
  onMonthChange: (month: YearMonth) => void;
  onDayPress: (date: LocalDate) => void;
};

/** 表の中のフォーカス。Tabで止まるマスは1つだけにして、その先は矢印キーで移る。 */
export function useDayFocus({
  month,
  today,
  onMonthChange,
  onDayPress,
}: Props) {
  // nextは、移る先の日。その月が出るまでは、今のマスにフォーカスを置いたままにする。
  const [{ last, next }, setFocus] = useState<{
    last?: LocalDate;
    next?: LocalDate;
  }>({});
  const [stopRef] = useState(createStopRef);
  const dates = monthGrid(month);
  const stop =
    [next, last, today].find((date) => date && dates.includes(date)) ??
    `${month}-01`;

  return {
    stop,
    stopRef,
    onDayFocus: (date: LocalDate) => setFocus({ last: date }),
    onKeyDown(event: KeyboardEvent) {
      const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
      // 「戻る」などの、ブラウザのショートカットを残す。
      if (altKey || ctrlKey || metaKey || shiftKey) return;
      if (key === "Enter" && next) {
        // フォーカスはまだ前のマスにあるので、そのまま押すと前の日が開く。
        event.preventDefault();
        onDayPress(next);
        return;
      }
      // 押し続けている間も、描き直しを待たずに、移る先から数える。
      const date = dateByKey(key, next ?? stop);
      if (!date) return;
      event.preventDefault();
      setFocus({ last, next: date });
      if (key.startsWith("Page") || !dates.includes(date)) {
        onMonthChange(toYearMonth(date));
      }
    },
  };
}
