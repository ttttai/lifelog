import type { LocalDate } from "@lifelog/contract";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useRef } from "react";
import type { AccountBookTab } from "../features/account-book/account-book-screen";
import type { CalendarView } from "../features/calendar/view-switch";
import { useToday } from "../lib/use-today";
import { calendarMonth } from "./calendar-search";

/** 家計簿か検索の行から開いた画面で、useLeaveで戻る先を伝える名前。homeはuseLeaveと同じにする。 */
export function useLeaveLabel(home: "/" | "/account-book") {
  const router = useRouter();
  const { openedFromAccountBook, openedFromSearch } = useLocation({
    select: ({ state }) => state,
  });
  const canGoBack = router.history.canGoBack();
  if (canGoBack && openedFromSearch) return "検索へ戻る";
  const leadsToAccountBook = canGoBack
    ? openedFromAccountBook === true
    : home === "/account-book";
  return leadsToAccountBook ? "資産管理へ戻る" : "カレンダーへ戻る";
}

/**
 * 開く前の画面に戻る。URLを直接開いていたら、homeに移る。
 * onArriveは、戻った先のURLに変わったときに呼ぶ。
 * 家計簿は、tabを開く。viewを渡すと、そのときのカレンダーはその内容になる。日付を渡すと、その月になる。
 */
export function useLeave(
  home:
    | "/"
    | "/todos"
    | "/account-book"
    | "/assets"
    | "/settings/categories" = "/",
  view?: CalendarView,
  tab: AccountBookTab = "fixed-costs",
) {
  const router = useRouter();
  const navigate = useNavigate();
  const today = useToday();
  // 戻るのは後から反映されるので、その間に続けて呼ばれても2つ戻らないようにする。
  const left = useRef(false);

  const leave = (date?: LocalDate, onArrive?: () => void) => {
    if (onArrive) {
      const stop = router.history.subscribe(() => {
        stop();
        onArrive();
      });
    }
    if (router.history.canGoBack()) {
      router.history.back();
      return;
    }
    navigate({
      to: home,
      search: (current) => ({
        ...current,
        // 追加の画面に最初に入れておいたものを、次の追加に引き継がない。
        event: undefined,
        ...(home === "/" && { kind: undefined }),
        ...(home === "/todos" && { day: undefined }),
        ...(home === "/account-book" && {
          tab,
          from: undefined,
        }),
        ...(view && { view }),
        ...(date && { month: calendarMonth(date, today) }),
      }),
      replace: true,
    });
  };

  return (date?: LocalDate, onArrive?: () => void) => {
    if (left.current) return;
    left.current = true;
    const sheet = router.history.location.state.formSheet;
    if (!sheet) {
      leave(date, onArrive);
      return;
    }
    // 保存を待つ間に「進む」で選ぶ画面を開き直していたら、フォームに戻ってから離れる。
    const stop = router.history.subscribe(() => {
      stop();
      // 知らせている途中に登録すると、その場で呼ばれてしまう。
      queueMicrotask(() => leave(date, onArrive));
    });
    router.history.go(-sheet.depth);
  };
}
