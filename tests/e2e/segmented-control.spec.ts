import { expect, test } from "@playwright/test";
import { openCalendar } from "./open-calendar";

// 切り替えのある画面と、その数。
const screens = [
  { path: "/", count: 2 },
  { path: "/todos", count: 2 },
  { path: "/account-book", count: 2 },
  { path: "/events/new", count: 2 },
  { path: "/todos/new", count: 2 },
  { path: "/transactions/new?kind=expense", count: 2 },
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

      const found = await groups.evaluateAll((elements) => {
        const pressable = [
          ...document.querySelectorAll("a, button, input, select, textarea"),
        ];
        return elements.flatMap((group) =>
          [...group.querySelectorAll("input")].map((radio) => {
            radio.scrollIntoView({ block: "center" });
            const area = radio.getBoundingClientRect();
            const x = area.x + area.width / 2;
            const hit = (y: number) => document.elementFromPoint(x, y);
            return {
              height: area.height,
              visible: Math.round(
                radio.closest("div")?.getBoundingClientRect().height ?? 0,
              ),
              ends:
                hit(area.top + 1) === radio && hit(area.bottom - 1) === radio,
              overlapped: pressable
                .filter((other) => {
                  const box = other.getBoundingClientRect();
                  // 小数の誤差は、重なりに数えない。
                  return (
                    other !== radio &&
                    box.width > 1 &&
                    getComputedStyle(other).position !== "fixed" &&
                    box.left < area.right - 0.1 &&
                    box.right > area.left + 0.1 &&
                    box.top < area.bottom - 0.1 &&
                    box.bottom > area.top + 0.1
                  );
                })
                .map((other) => other.getAttribute("aria-label") ?? other.id),
            };
          }),
        );
      });
      for (const { height, visible, ends, overlapped } of found) {
        expect(height).toBeGreaterThanOrEqual(44);
        expect([34, 36]).toContain(visible);
        expect(ends).toBe(true);
        expect(overlapped).toEqual([]);
      }
    }
  });
}
