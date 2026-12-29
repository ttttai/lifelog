import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // 最後のタップを、次のテストまで覚えておかないようにする。
  globalThis.window?.dispatchEvent(new MouseEvent("click"));
});

// ルーターが画面の切り替えで呼ぶが、jsdomにはない。
if (typeof window !== "undefined") {
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  // jsdomは大きさを計算しないので、変わったことも知らせない。
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
