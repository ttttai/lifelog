import type { AnyRouter } from "@tanstack/react-router";
import { focusHeading } from "../lib/focus-heading";

// 家計簿の明細を絞り込んでいるカテゴリ。
const categoryOf = ({ search }: { search: { category?: string } }) =>
  search.category;

export function focusHeadingOnNavigation(router: AnyRouter) {
  router.subscribe(
    "onRendered",
    ({ fromLocation, toLocation, pathChanged }) => {
      if (toLocation.state.startsSearch) {
        document.querySelector<HTMLElement>("input[type=search]")?.focus();
        return;
      }
      // 最初に開いたときは、移る前の場所がない。
      if (!fromLocation || toLocation.state.switchedKind) return;
      // 家計簿のカテゴリを押すか、絞り込みを外すと、押したものが消える。
      const lostFocus =
        categoryOf(fromLocation) !== categoryOf(toLocation) &&
        document.activeElement === document.body;
      if (!pathChanged && !lostFocus) return;
      // 開いてすぐに入力できる画面では、見出しではなく入力欄に置いてある。
      if (document.activeElement?.closest("[data-initial-focus]")) return;
      focusHeading();
    },
  );
}
