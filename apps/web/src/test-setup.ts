import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import type * as RepeatedTap from "./lib/use-repeated-tap";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // 最後のタップを、次のテストまで覚えておかないようにする。
  globalThis.window?.dispatchEvent(new MouseEvent("click"));
});

// jsdomではどこを押しても同じ場所になり、開いてすぐの操作が、すべてダブルタップの2回目に見える。
// 開いた直後の動きは、use-repeated-tap.test.tsとE2Eで確かめる。
vi.mock("./lib/use-repeated-tap", async (original) => ({
  ...(await original<typeof RepeatedTap>()),
  ignoreOpeningTap: () => {},
}));

// ルーターが画面の切り替えで呼ぶが、jsdomにはない。
if (typeof window !== "undefined") {
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  // jsdomは画面の幅も指での操作も調べられないので、幅はスマホ、操作はマウスとして扱う。
  // 指で操作する端末にするテストは、test-touch.tsを使う。
  window.matchMedia = (media) =>
    Object.assign(new EventTarget(), {
      media,
      matches: false,
      onchange: null,
      addListener() {},
      removeListener() {},
    });
  // jsdomは大きさを計算しないので、変わったことも知らせない。
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
