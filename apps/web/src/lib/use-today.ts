import {
  type LocalDate,
  msUntilNextDayInJapan,
  todayInJapan,
} from "@lifelog/contract";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const waitForNextDay = () => {
    timer = setTimeout(update, msUntilNextDayInJapan(new Date()));
  };
  const update = () => {
    clearTimeout(timer);
    onChange();
    waitForNextDay();
  };
  // 端末が眠っている間はタイマーが遅れるので、画面に戻ったときにも確かめる。
  // PCでは、表示したまま眠るとvisibilitychangeが起きないことがあるので、focusも使う。
  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") update();
  };

  waitForNextDay();
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("focus", update);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("focus", update);
  };
}

const getToday = () => todayInJapan(new Date());

/** 日本の今日の日付。開いたまま日付が変わると、新しい日付になる。 */
export function useToday(): LocalDate {
  return useSyncExternalStore(subscribe, getToday);
}
