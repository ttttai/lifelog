import { expect, test } from "@playwright/test";
import { openCalendar } from "./open-calendar";
import { expectPressableSwitches } from "./pressable-areas";

// 切り替えのある画面と、その数。
const screens = [
  { path: "/", count: 2 },
  { path: "/todos", count: 2 },
  { path: "/account-book", count: 2 },
  { path: "/events/new", count: 2 },
  { path: "/todos/new", count: 2 },
  { path: "/transactions/new?kind=expense", count: 1 },
  { path: "/settings/categories", count: 1 },
];

for (const { path, count } of screens) {
  test(`${path}の切り替えは、見た目を変えずに44px以上の高さで押せて、ほかの押せるものに重ならない`, async ({
    page,
  }) => {
    await openCalendar(page, "2027-01-14T03:00:00Z");
    const own = page.viewportSize();
    if (!own) throw new Error("画面の大きさがありません");
    // 768pxからは、切り替えの高さがスマホと変わる。
    const sizes = own.width < 768 ? [own] : [{ width: 800, height: 900 }, own];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.goto(path);
      const groups = page
        .getByRole("group")
        .filter({ has: page.getByRole("radio") });
      await expect(groups).toHaveCount(count);
      await expectPressableSwitches(groups);
    }
  });
}
