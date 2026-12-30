import { expect, type Locator } from "@playwright/test";

/** 切り替えが、見た目を変えずに44px以上の高さで押せて、ほかの押せるものに重ならないこと。 */
export async function expectPressableSwitches(groups: Locator) {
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
          ends: hit(area.top + 1) === radio && hit(area.bottom - 1) === radio,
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
  expect(found.length).toBeGreaterThan(0);
  for (const { height, visible, ends, overlapped } of found) {
    expect(height).toBeGreaterThanOrEqual(44);
    expect([34, 36]).toContain(visible);
    expect(ends).toBe(true);
    expect(overlapped).toEqual([]);
  }
}
