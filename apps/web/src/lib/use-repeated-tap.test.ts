import { renderHook } from "@testing-library/react";
import type { MouseEvent } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { ignoreOpeningTap, useRepeatedTap } from "./use-repeated-tap";

vi.unmock("./use-repeated-tap");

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

/** 時刻atに、画面のyの高さを押す。下にあるものに届いたイベントを返す。 */
function press(at: number, y = 80, detail = 1) {
  const reached: string[] = [];
  const target = document.createElement("button");
  document.body.append(target);
  // キーボードでは、clickだけが届く。
  const types = detail ? ["pointerdown", "mousedown", "click"] : ["click"];
  for (const type of types) {
    target.addEventListener(type, () => reached.push(type));
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: 330,
      clientY: y,
      detail: type === "pointerdown" ? 0 : detail,
    });
    Object.defineProperty(event, "timeStamp", { value: at });
    target.dispatchEvent(event);
  }
  target.remove();
  return reached;
}
/** 時刻atに出る。 */
const open = (at: number) => {
  vi.spyOn(performance, "now").mockReturnValue(at);
  return ignoreOpeningTap(document.createElement("div"));
};
afterEach(() => vi.restoreAllMocks());
const ALL = ["pointerdown", "mousedown", "click"];

test("開いた後に続けて同じ場所を押しても、何回目でも、何も届かない", () => {
  press(0);
  open(30);
  expect(press(210)).toEqual([]);
  expect(press(420, 90)).toEqual([]);
  expect(press(630)).toEqual([]);

  // 間を空ければ押せて、その後は続けて押せる。
  expect(press(1130)).toEqual(ALL);
  expect(press(1230)).toEqual(ALL);
});

test("出るのが遅れても、続けて押した分は届かない", () => {
  press(0);
  // 出る前の2回目は、開くボタンに届く。
  expect(press(200)).toEqual(ALL);
  open(250);
  expect(press(500)).toEqual([]);

  // 端末が遅いと、2回目は、出た後になってから押したことになる。
  press(2000);
  open(3000);
  expect(press(3050)).toEqual([]);
});

test("少し待てば、同じ場所を押せる", () => {
  press(0);
  open(30);
  expect(press(500)).toEqual(ALL);

  press(1000);
  open(2000);
  expect(press(2250)).toEqual(ALL);
});

test("離れた場所とキーボードは、開いてすぐでも届く", () => {
  press(0);
  open(30);
  expect(press(100, 120)).toEqual(ALL);
  // 離れた場所を押した後は、開いた場所でも待たせない。
  expect(press(200)).toEqual(ALL);

  press(1000);
  open(1030);
  expect(press(1100, 80, 0)).toEqual(["click"]);
});

test("すぐに閉じたら、同じ場所をすぐに押せる", () => {
  press(0);
  open(30)?.();
  expect(press(200)).toEqual(ALL);
});

test("キーボードかブラウザの「戻る」「進む」で開いたときは、すぐに押せる", () => {
  press(0);
  press(100, 80, 0);
  open(130);
  expect(press(200)).toEqual(ALL);

  press(1000);
  const event = new Event("popstate");
  Object.defineProperty(event, "timeStamp", { value: 2000 });
  window.dispatchEvent(event);
  open(2030);
  expect(press(2050)).toEqual(ALL);
});
