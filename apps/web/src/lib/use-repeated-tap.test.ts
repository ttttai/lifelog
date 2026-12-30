import { renderHook } from "@testing-library/react";
import type { MouseEvent } from "react";
import { expect, test } from "vitest";
import { useRepeatedTap } from "./use-repeated-tap";

/** idの行を、時刻atに押す。続けて押した分とみなして、無視したらfalse。 */
function setUp() {
  const { result } = renderHook(useRepeatedTap);
  return (id: string, at: number, clientY = 80) => {
    const { onClickCapture, isRepeated, remember } = result.current;
    onClickCapture({
      detail: 1,
      clientX: 330,
      clientY,
      timeStamp: at,
    } as MouseEvent);
    if (isRepeated(id)) return false;
    remember(id);
    return true;
  };
}

test("続けて押している間は、何回目でも、同じ場所に来たほかの行を押さない", () => {
  const tap = setUp();
  expect(tap("a", 0)).toBe(true);
  expect(tap("b", 210)).toBe(false);
  expect(tap("b", 420)).toBe(false);
  expect(tap("b", 630)).toBe(false);

  // 間を空ければ押せる。
  expect(tap("b", 1040)).toBe(true);
});

test("同じ行と、離れた場所の行は、続けて押せる", () => {
  const tap = setUp();
  expect(tap("a", 0)).toBe(true);
  expect(tap("a", 100)).toBe(true);
  expect(tap("b", 200, 200)).toBe(true);
});
