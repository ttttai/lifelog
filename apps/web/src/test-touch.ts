import { vi } from "vitest";

/** 指で操作する端末として動かす。描く前に呼ぶ。 */
export function stubTouch() {
  const original = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((media) =>
    Object.assign(original(media), { matches: media === "(pointer: coarse)" }),
  );
}
