import { expect, type Locator } from "@playwright/test";

/**
 * ホイールで動かした後に、itemの入ったスクロールする部分が、最後まで進んで止まるのを待つ。
 * 途中で位置を測ると、後からずれる。中身が収まっていてスクロールしないときは、すぐに終わる。
 */
export const scrolledToEnd = (item: Locator) =>
  expect
    .poll(() =>
      item.evaluate(async (element) => {
        let area = element.parentElement;
        while (area && !/auto|scroll/.test(getComputedStyle(area).overflowY)) {
          area = area.parentElement;
        }
        if (!area) throw new Error("スクロールする部分がありません");
        const top = area.scrollTop;
        await new Promise((resolve) => setTimeout(resolve, 100));
        // scrollTopだけは、小数になることがある。
        const rest = area.scrollHeight - area.clientHeight - top;
        return area.scrollTop === top && Math.abs(rest) < 1;
      }),
    )
    .toBe(true);
