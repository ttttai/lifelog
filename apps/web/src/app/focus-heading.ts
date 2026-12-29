import type { AnyRouter } from "@tanstack/react-router";

// 画面を移ったことがキーボードや読み上げでもわかるように、新しい画面の見出しに移る。
export function focusHeadingOnNavigation(router: AnyRouter) {
  router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
    // 最初に開いたときは、移る前の場所がない。
    if (!fromLocation || !pathChanged) return;
    const heading = document.querySelector("h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
}
