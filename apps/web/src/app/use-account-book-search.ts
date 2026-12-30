import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useRef } from "react";
import {
  type AccountBookSearch,
  validateAccountBookSearch,
} from "./account-book-search";
import { type CalendarSearch, validateCalendarSearch } from "./calendar-search";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** 家計簿のカテゴリを押して積んだ履歴。1つ前も、絞り込んでいない家計簿になる。 */
    openedFromBreakdown?: true;
  }
}

type Search = CalendarSearch & AccountBookSearch;

const PATH = "/account-book";
const KEYS = ["month", "member", "view", "tab", "category"] as const;

/** 家計簿のURLの検索パラメータと、その変え方。戻るボタンで切り替えをたどらないように、履歴は置き換える。 */
export function useAccountBookSearch() {
  const search = useSearch({ from: PATH });
  const navigate = useNavigate();
  const router = useRouter();
  // 1つ前に戻っている間の、戻った後の内容。
  const target = useRef<Search>(undefined);

  // 画面を描き直す前に続けて操作されることがあるので、今のURLを確かめる。
  const current = (): Search => {
    const search = router.options.parseSearch(router.history.location.search);
    return {
      ...validateCalendarSearch(search),
      ...validateAccountBookSearch(search),
    };
  };
  const replace = (next: Search) =>
    navigate({ to: PATH, search: next, state: true, replace: true });

  const change = (changed: (current: Search) => Search) => {
    if (target.current) {
      target.current = { ...target.current, ...changed(target.current) };
      return;
    }
    const before = current();
    const next = { ...before, ...changed(before) };
    // 積んだ履歴には、いつも絞り込みを付けておく。外すときにそこで置き換えると、
    // 1つ前と同じ内容が並び、「戻る」を押しても変わらないことがあるので、1つ前に戻る。
    if (
      next.category !== undefined ||
      !router.history.location.state.openedFromBreakdown
    ) {
      replace(next);
      return;
    }
    target.current = next;
    const stop = router.history.subscribe(() => {
      stop();
      const wanted = target.current;
      target.current = undefined;
      if (!wanted || router.history.location.pathname !== PATH) return;
      // 戻った先と違うところがあれば、選んだ内容にそろえる。
      const landed = current();
      if (KEYS.some((key) => landed[key] !== wanted[key])) replace(wanted);
    });
    router.history.back();
  };

  return { search, change };
}
