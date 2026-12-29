import {
  type LocalDate,
  monthGrid,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import { type FocusEvent, type KeyboardEvent, useState } from "react";
import { dateByKey } from "./date-by-key";

// Tabで止まるマスが変わるときに、フォーカスも新しいマスへ移す。マスが表から消えるときも、
// 消える前に確かめて、同じ描き直しの中で移すので、フォーカスはなくならない。
function createStop() {
  let hadFocus = false;
  let moving = false;
  return {
    /** ここからフォーカスを移している間か。 */
    isMoving: () => moving,
    ref(button: HTMLButtonElement) {
      if (hadFocus) {
        moving = true;
        button.focus({ preventScroll: true });
        moving = false;
      }
      return () => {
        hadFocus = button === document.activeElement;
      };
    },
  };
}

type Focus = {
  /** 最後に選んだ日。 */
  last?: LocalDate;
  /** キーで移る先の日。その月が出るまでは、今のマスにフォーカスを置いたままにする。 */
  next?: LocalDate;
  /** 表の中にフォーカスがあるか。 */
  inside: boolean;
};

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
  const [{ last, next, inside }, setFocus] = useState<Focus>({ inside: false });
  const [stopHolder] = useState(createStop);
  const dates = monthGrid(month);
  const inMonth = (date: LocalDate) => toYearMonth(date) === month;
  // 前後の月の日で止まるのは、そこにフォーカスがある間だけにする。
  const canStop = (date?: LocalDate) =>
    date && (inside ? dates.includes(date) : inMonth(date));
  const stop =
    [next, last].find(canStop) ?? (inMonth(today) ? today : `${month}-01`);

  return {
    stop,
    stopRef: stopHolder.ref,
    onDayFocus(date: LocalDate) {
      // スワイプなどで月が変わって移った日は、利用者が選んだ日ではない。
      const chosen = !stopHolder.isMoving() || date === next;
      setFocus({ last: chosen ? date : last, inside: true });
    },
    onBlur({ currentTarget, relatedTarget }: FocusEvent) {
      // ほかのウインドウに移っただけなら、フォーカスのある要素は変わらない。
      const target = relatedTarget ?? document.activeElement;
      if (currentTarget.contains(target)) return;
      setFocus({ last, next, inside: false });
    },
    onKeyDown(event: KeyboardEvent) {
      const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
      // 「戻る」などの、ブラウザのショートカットを残す。
      if (altKey || ctrlKey || metaKey || shiftKey) return;
      if ((key === "Enter" || key === " ") && next) {
        // フォーカスはまだ前のマスにあるので、そのまま押すと前の日が開く。
        event.preventDefault();
        onDayPress(next);
        return;
      }
      // 押し続けている間も、描き直しを待たずに、移る先から数える。
      const date = dateByKey(key, next ?? stop);
      if (!date) return;
      event.preventDefault();
      setFocus({ last, next: date, inside: true });
      if (key.startsWith("Page") || !dates.includes(date)) {
        onMonthChange(toYearMonth(date));
      }
    },
  };
}
