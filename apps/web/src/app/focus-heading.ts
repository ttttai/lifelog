import type { AnyRouter } from "@tanstack/react-router";
import { focusHeading } from "../lib/focus-heading";

export function focusHeadingOnNavigation(router: AnyRouter) {
  router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
    // 最初に開いたときは、移る前の場所がない。
    if (fromLocation && pathChanged) focusHeading();
  });
}
